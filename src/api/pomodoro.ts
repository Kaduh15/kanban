import { isValidTaskList, type Task } from "../features/board/model";
import { type ApiRequestOptions, type ApiResult, apiRequest } from "./client";

export const POMODORO_MODES = ["focus", "break"] as const;
export type PomodoroMode = (typeof POMODORO_MODES)[number];

export const POMODORO_STATES = ["running", "paused", "finished"] as const;
export type PomodoroTimerState = (typeof POMODORO_STATES)[number];

export const POMODORO_ACTIONS = [
  "startFocus",
  "startBreak",
  "pause",
  "resume",
  "reset",
  "complete",
] as const;
export type PomodoroAction = (typeof POMODORO_ACTIONS)[number];

export interface PomodoroTimer {
  readonly taskId: string;
  readonly mode: PomodoroMode;
  readonly state: PomodoroTimerState;
  readonly remainingMs: number;
  readonly endsAt: string | null;
  readonly focusCycles: number;
}

export interface PomodoroSnapshot {
  readonly revision: string;
  readonly serverNow: string;
  readonly timers: readonly PomodoroTimer[];
  readonly pausedTaskId?: string;
  readonly task?: Task | null;
}

export interface PomodoroActionInput {
  readonly operationId: string;
  readonly taskId: string;
  readonly revision: string;
  readonly action: PomodoroAction;
}

const REVISION_FORMAT = /^(0|[1-9]\d{0,18})$/u;
const MAX_DURATION_MS = 1_500_000;

function invalidResponse<T>(status: number): ApiResult<T> {
  return {
    ok: false,
    status,
    code: "INVALID_RESPONSE",
    message: "Resposta inválida do servidor.",
    networkError: false,
    aborted: false,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIsoInstant(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && Number.isFinite(Date.parse(value));
}

function isMode(value: unknown): value is PomodoroMode {
  return typeof value === "string" && (POMODORO_MODES as readonly string[]).includes(value);
}

function isState(value: unknown): value is PomodoroTimerState {
  return typeof value === "string" && (POMODORO_STATES as readonly string[]).includes(value);
}

export function isPomodoroAction(value: unknown): value is PomodoroAction {
  return typeof value === "string" && (POMODORO_ACTIONS as readonly string[]).includes(value);
}

function parseTimer(value: unknown): PomodoroTimer | null {
  if (!isRecord(value)) {
    return null;
  }
  const { taskId, mode, state, remainingMs, endsAt, focusCycles } = value;
  if (typeof taskId !== "string" || taskId.trim().length === 0) {
    return null;
  }
  if (!isMode(mode) || !isState(state)) {
    return null;
  }
  if (
    typeof remainingMs !== "number" ||
    !Number.isInteger(remainingMs) ||
    remainingMs < 0 ||
    remainingMs > MAX_DURATION_MS
  ) {
    return null;
  }
  if (endsAt !== null && !isIsoInstant(endsAt)) {
    return null;
  }
  const duration = mode === "focus" ? MAX_DURATION_MS : 300_000;
  if (state === "running" && (endsAt === null || remainingMs > duration)) {
    return null;
  }
  if (state === "paused" && (endsAt !== null || remainingMs < 1 || remainingMs > duration)) {
    return null;
  }
  if (state === "finished" && (endsAt !== null || remainingMs !== 0)) {
    return null;
  }
  if (typeof focusCycles !== "number" || !Number.isInteger(focusCycles) || focusCycles < 0) {
    return null;
  }
  return { taskId, mode, state, remainingMs, endsAt, focusCycles };
}

function normalizeTask(task: Task): Task {
  const normalized: Task = {
    id: task.id,
    title: task.title,
    column: task.column,
    description: task.description ?? null,
    priority: task.priority ?? null,
    label: task.label ?? null,
  };
  const cycles = task.focusCycles;
  if (typeof cycles === "number" && Number.isInteger(cycles) && cycles >= 0) {
    return { ...normalized, focusCycles: cycles };
  }
  return normalized;
}

function parseTask(value: unknown): Task | null | undefined {
  if (value === null) {
    return null;
  }
  if (!isValidTaskList([value])) {
    return undefined;
  }
  return normalizeTask(value as Task);
}

function parseSnapshot(value: unknown): PomodoroSnapshot | null {
  if (!isRecord(value)) {
    return null;
  }
  const { revision, serverNow, timers, pausedTaskId, task } = value;
  if (typeof revision !== "string" || !REVISION_FORMAT.test(revision)) {
    return null;
  }
  if (!isIsoInstant(serverNow) || !Array.isArray(timers)) {
    return null;
  }
  const parsedTimers: PomodoroTimer[] = [];
  const seen = new Set<string>();
  for (const item of timers) {
    const timer = parseTimer(item);
    if (!timer || seen.has(timer.taskId)) {
      return null;
    }
    seen.add(timer.taskId);
    parsedTimers.push(timer);
  }
  if (pausedTaskId !== undefined && typeof pausedTaskId !== "string") {
    return null;
  }
  if (task !== undefined) {
    const parsedTask = parseTask(task);
    if (parsedTask === undefined) {
      return null;
    }
    return pausedTaskId === undefined
      ? { revision, serverNow, timers: parsedTimers, task: parsedTask }
      : { revision, serverNow, timers: parsedTimers, pausedTaskId, task: parsedTask };
  }
  return pausedTaskId === undefined
    ? { revision, serverNow, timers: parsedTimers }
    : { revision, serverNow, timers: parsedTimers, pausedTaskId };
}

function withPomodoro(result: ApiResult<unknown>): ApiResult<PomodoroSnapshot> {
  if (!result.ok) {
    return result;
  }
  const snapshot = parseSnapshot(result.data);
  if (snapshot === null) {
    return invalidResponse(result.status);
  }
  return { ok: true, status: result.status, data: snapshot };
}

export async function getPomodoro(signal?: AbortSignal): Promise<ApiResult<PomodoroSnapshot>> {
  const result = withPomodoro(await apiRequest<unknown>("/api/pomodoro", { signal }));
  if (result.ok && result.data.task !== undefined) {
    return invalidResponse(result.status);
  }
  return result;
}

export async function sendPomodoroAction(
  input: PomodoroActionInput,
  signal?: AbortSignal,
): Promise<ApiResult<PomodoroSnapshot>> {
  const options: ApiRequestOptions = { method: "POST", body: input, signal };
  const result = withPomodoro(await apiRequest<unknown>("/api/pomodoro", options));
  if (!result.ok) {
    return result;
  }
  const { task } = result.data;
  if (input.action === "startFocus") {
    if (
      task === undefined ||
      (task !== null && task.id.toLowerCase() !== input.taskId.toLowerCase())
    ) {
      return invalidResponse(result.status);
    }
  } else if (task !== undefined) {
    return invalidResponse(result.status);
  }
  return result;
}
