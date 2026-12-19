import { isValidTaskList, type Column, type Task } from "../features/board/model";
import { type ApiRequestOptions, type ApiResult, apiRequest } from "./client";

export interface CreateTaskInput {
  readonly operationId: string;
  readonly title: string;
}

export interface MoveTaskInput {
  readonly operationId: string;
  readonly column: Column;
}

export interface TasksPayload {
  readonly tasks: readonly Task[];
}

export interface TaskPayload {
  readonly task: Task;
}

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

function withTasks(result: ApiResult<unknown>): ApiResult<TasksPayload> {
  if (!result.ok) {
    return result;
  }
  if (!isRecord(result.data) || !isValidTaskList(result.data.tasks)) {
    return invalidResponse(result.status);
  }
  return {
    ok: true,
    status: result.status,
    data: { tasks: result.data.tasks.map(({ id, title, column }) => ({ id, title, column })) },
  };
}

function withTask(result: ApiResult<unknown>): ApiResult<TaskPayload> {
  if (!result.ok) {
    return result;
  }
  if (!isRecord(result.data)) {
    return invalidResponse(result.status);
  }
  const task = result.data.task;
  if (!isValidTaskList([task])) {
    return invalidResponse(result.status);
  }
  const validated = task as Task;
  return {
    ok: true,
    status: result.status,
    data: { task: { id: validated.id, title: validated.title, column: validated.column } },
  };
}

export interface ImportTasksInput {
  readonly operationId: string;
  readonly tasks: readonly Task[];
}

export interface ImportPayload {
  readonly imported: number;
}

function withImported(result: ApiResult<unknown>): ApiResult<ImportPayload> {
  if (!result.ok) {
    return result;
  }
  if (
    !isRecord(result.data) ||
    !Number.isInteger(result.data.imported) ||
    (result.data.imported as number) < 0
  ) {
    return invalidResponse(result.status);
  }
  return {
    ok: true,
    status: result.status,
    data: { imported: result.data.imported as number },
  };
}

export async function getTasks(signal?: AbortSignal): Promise<ApiResult<TasksPayload>> {
  return withTasks(await apiRequest<unknown>("/api/tasks", { signal }));
}

export async function importTasks(
  input: ImportTasksInput,
  signal?: AbortSignal,
): Promise<ApiResult<ImportPayload>> {
  const options: ApiRequestOptions = { method: "POST", body: input, signal };
  return withImported(await apiRequest<unknown>("/api/tasks/import", options));
}

export async function createTask(
  input: CreateTaskInput,
  signal?: AbortSignal,
): Promise<ApiResult<TaskPayload>> {
  const options: ApiRequestOptions = { method: "POST", body: input, signal };
  return withTask(await apiRequest<unknown>("/api/tasks", options));
}

export async function moveTask(
  id: string,
  input: MoveTaskInput,
  signal?: AbortSignal,
): Promise<ApiResult<TaskPayload>> {
  const options: ApiRequestOptions = { method: "PATCH", body: input, signal };
  return withTask(await apiRequest<unknown>(`/api/tasks/${encodeURIComponent(id)}`, options));
}

export function createOperationId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
