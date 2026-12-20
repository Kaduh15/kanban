import { randomBytes, randomUUID } from "node:crypto";
import type { BrowserContext, Route } from "@playwright/test";

export type MockColumn = "backlog" | "today" | "doing" | "done";
export type MockPriority = "low" | "medium" | "high";

export interface MockTask {
  readonly id: string;
  readonly title: string;
  readonly column: MockColumn;
  readonly description?: string | null;
  readonly priority?: MockPriority | null;
  readonly label?: string | null;
  readonly focusCycles?: number;
}

export type MockTimerMode = "focus" | "break";
export type MockTimerState = "running" | "paused" | "finished";
export type MockPomodoroAction =
  "startFocus" | "startBreak" | "pause" | "resume" | "reset" | "complete";

export interface MockPomodoroTimer {
  readonly taskId: string;
  readonly mode: MockTimerMode;
  readonly state: MockTimerState;
  readonly remainingMs: number;
  readonly endsAt: number | null;
  readonly focusCycles: number;
}

export interface MockPomodoroState {
  revision: bigint;
  readonly timers: Map<string, MockPomodoroTimer>;
}

export type MockTheme = "light" | "dark";

export interface MockAccount {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly password: string;
  theme: MockTheme | null;
}

export interface Gate {
  readonly promise: Promise<void>;
  readonly open: () => void;
}

export function createGate(): Gate {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { promise, open };
}

export interface MockAuthState {
  readonly accounts: Map<string, MockAccount>;
  readonly sessions: Map<string, string>;
  readonly boards: Map<string, MockTask[]>;
  readonly operations: Map<string, { readonly requestHash: string; readonly result: unknown }>;
  readonly pomodoros: Map<string, MockPomodoroState>;
}

export function createMockAuthState(accounts: readonly MockAccount[] = []): MockAuthState {
  return {
    accounts: new Map(accounts.map((account) => [account.email, account])),
    sessions: new Map(),
    boards: new Map(),
    operations: new Map(),
    pomodoros: new Map(),
  };
}

export function mockAccount(
  name: string,
  email: string,
  password = "uma senha bem longa",
): MockAccount {
  return { id: randomUUID(), name, email, password, theme: null };
}

export function mockTask(
  title: string,
  column: MockColumn = "backlog",
  id = randomUUID(),
  details: {
    readonly description?: string | null;
    readonly priority?: MockPriority | null;
    readonly label?: string | null;
    readonly focusCycles?: number;
  } = {},
): MockTask {
  return { id, title, column, ...details };
}

export function setAccountTasks(
  state: MockAuthState,
  account: MockAccount,
  tasks: readonly MockTask[],
) {
  state.boards.set(
    account.id,
    tasks.map((task) => ({ ...task })),
  );
}

export function accountTasks(state: MockAuthState, account: MockAccount): MockTask[] {
  return (state.boards.get(account.id) ?? []).map((task) => ({ ...task }));
}

export function accountPomodoro(state: MockAuthState, account: MockAccount): MockPomodoroState {
  let pomodoro = state.pomodoros.get(account.id);
  if (!pomodoro) {
    pomodoro = { revision: 0n, timers: new Map() };
    state.pomodoros.set(account.id, pomodoro);
  }
  return pomodoro;
}

export function expireMockTimer(
  state: MockAuthState,
  account: MockAccount,
  taskId: string,
  msAgo = 1_000,
) {
  const timer = accountPomodoro(state, account).timers.get(taskId);
  if (timer && timer.state === "running") {
    accountPomodoro(state, account).timers.set(taskId, {
      ...timer,
      endsAt: Date.now() - msAgo,
    });
  }
}

export function setMockTimerRemaining(
  state: MockAuthState,
  account: MockAccount,
  taskId: string,
  remainingMs: number,
) {
  const timer = accountPomodoro(state, account).timers.get(taskId);
  if (timer && timer.state === "running") {
    accountPomodoro(state, account).timers.set(taskId, {
      ...timer,
      endsAt: Date.now() + remainingMs,
    });
  }
}

export async function seedSessionCookie(
  context: BrowserContext,
  state: MockAuthState,
  account: MockAccount,
  origin = "http://127.0.0.1:4783",
) {
  const token = randomBytes(32).toString("base64url");
  state.sessions.set(token, account.id);
  await context.addCookies([
    { name: COOKIE_NAME, value: token, url: origin, httpOnly: true, sameSite: "Lax" },
  ]);
}

export interface QueuedResponse {
  readonly status: number;
  readonly body: unknown;
}

export interface RecordedRequest {
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
}

export interface MockAuthApi {
  readonly state: MockAuthState;
  readonly requests: RecordedRequest[];
  sessionGate: Gate | null;
  loginGate: Gate | null;
  registerGate: Gate | null;
  logoutGate: Gate | null;
  tasksGate: Gate | null;
  mutationGate: Gate | null;
  importGate: Gate | null;
  pomodoroGate: Gate | null;
  pomodoroGetGate: Gate | null;
  sessionFailuresRemaining: number;
  themeGate: Gate | null;
  themeSessionExpiredRemaining: number;
  themeFailuresRemaining: number;
  themeNetworkFailuresRemaining: number;
  themeAfterCommitFailuresRemaining: number;
  logoutFailuresRemaining: number;
  logoutNetworkFailuresRemaining: number;
  tasksFailuresRemaining: number;
  tasksNetworkFailuresRemaining: number;
  mutationFailuresRemaining: number;
  mutationNetworkFailuresRemaining: number;
  mutationAfterCommitFailuresRemaining: number;
  importFailuresRemaining: number;
  importNetworkFailuresRemaining: number;
  importAfterCommitFailuresRemaining: number;
  pomodoroFailuresRemaining: number;
  pomodoroNetworkFailuresRemaining: number;
  pomodoroAfterCommitFailuresRemaining: number;
  pomodoroGetFailuresRemaining: number;
  readonly loginOverrides: QueuedResponse[];
  readonly registerOverrides: QueuedResponse[];
  readonly logoutOverrides: QueuedResponse[];
}

const COOKIE_NAME = "kanban_session";
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const UUID_FORMAT = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/iu;
const COLUMNS: readonly MockColumn[] = ["backlog", "today", "doing", "done"];

function publicUser(account: MockAccount) {
  return { id: account.id, name: account.name, email: account.email, theme: account.theme };
}

function errorBody(code: string, message: string, field?: string) {
  return { error: { code, message, field } };
}

function sessionCookie(token: string) {
  return `${COOKIE_NAME}=${token}; Max-Age=31536000; Path=/; HttpOnly; SameSite=Lax`;
}

function expiredCookie() {
  return `${COOKIE_NAME}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax`;
}

function readToken(cookieHeader: string | undefined) {
  if (!cookieHeader) {
    return undefined;
  }
  const pairs = cookieHeader
    .split(";")
    .map((pair) => pair.trim())
    .filter((pair) => pair.startsWith(`${COOKIE_NAME}=`));
  return pairs.length === 1 ? pairs[0].slice(COOKIE_NAME.length + 1) : undefined;
}

function validPassword(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 256) {
    return false;
  }
  const length = [...value].length;
  return length >= 15 && length <= 128 && value.isWellFormed();
}

function isColumn(value: unknown): value is MockColumn {
  return typeof value === "string" && (COLUMNS as readonly string[]).includes(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_FORMAT.test(value);
}

function isTitle(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.isWellFormed() &&
    !value.includes("\0")
  );
}
function optionalText(value: unknown, limit: number): string | null | undefined {
  if (value === null) {
    return null;
  }
  if (typeof value !== "string" || !value.isWellFormed() || value.includes("\0")) {
    return undefined;
  }
  const trimmed = value.trim();
  return [...trimmed].length <= limit ? trimmed || null : undefined;
}

interface MockDetails {
  readonly title: string;
  readonly description: string | null;
  readonly priority: MockPriority | null;
  readonly label: string | null;
}

function parseTaskDetails(fields: Record<string, unknown>, complete: boolean): MockDetails | null {
  if (!isTitle(fields.title)) {
    return null;
  }
  let description: string | null = null;
  if ("description" in fields || complete) {
    const parsed = optionalText(fields.description ?? null, 500);
    if (parsed === undefined) {
      return null;
    }
    description = parsed;
  }
  let priority: MockPriority | null = null;
  if ("priority" in fields || complete) {
    const candidate = fields.priority ?? null;
    if (
      candidate !== null &&
      candidate !== "low" &&
      candidate !== "medium" &&
      candidate !== "high"
    ) {
      return null;
    }
    priority = candidate;
  }
  let label: string | null = null;
  if ("label" in fields || complete) {
    const parsed = optionalText(fields.label ?? null, 30);
    if (parsed === undefined) {
      return null;
    }
    label = parsed;
  }
  return { title: fields.title.trim(), description, priority, label };
}

function publicTask(task: MockTask) {
  return {
    id: task.id,
    title: task.title,
    column: task.column,
    description: task.description ?? null,
    priority: task.priority ?? null,
    label: task.label ?? null,
    focusCycles: task.focusCycles ?? 0,
  };
}

const POMODORO_DURATIONS: Record<MockTimerMode, number> = { focus: 1_500_000, break: 300_000 };
const POMODORO_ACTIONS: readonly MockPomodoroAction[] = [
  "startFocus",
  "startBreak",
  "pause",
  "resume",
  "reset",
  "complete",
];

function isPomodoroAction(value: unknown): value is MockPomodoroAction {
  return typeof value === "string" && (POMODORO_ACTIONS as readonly string[]).includes(value);
}

function timerRemaining(timer: MockPomodoroTimer, now = Date.now()): number {
  if (timer.state === "running" && timer.endsAt !== null) {
    return Math.max(0, timer.endsAt - now);
  }
  return Math.max(0, timer.remainingMs);
}

function pomodoroSnapshot(state: MockAuthState, account: MockAccount) {
  const pomodoro = accountPomodoro(state, account);
  const now = Date.now();
  const board = state.boards.get(account.id) ?? [];
  const timers = [...pomodoro.timers.values()]
    .sort((left, right) => left.taskId.localeCompare(right.taskId))
    .map((timer) => {
      const task = board.find((item) => item.id === timer.taskId);
      const focusCycles = task?.focusCycles ?? timer.focusCycles;
      if (timer.state === "running" && timer.endsAt !== null) {
        return {
          taskId: timer.taskId,
          mode: timer.mode,
          state: timer.state,
          remainingMs: timerRemaining(timer, now),
          endsAt: new Date(timer.endsAt).toISOString(),
          focusCycles,
        };
      }
      return {
        taskId: timer.taskId,
        mode: timer.mode,
        state: timer.state,
        remainingMs: timer.remainingMs,
        endsAt: null,
        focusCycles,
      };
    });
  return {
    revision: pomodoro.revision.toString(),
    serverNow: new Date(now).toISOString(),
    timers,
  };
}

async function json(route: Route, status: number, body: unknown, cookie?: string) {
  await route.fulfill({
    status,
    contentType: "application/json",
    headers: cookie ? { "Set-Cookie": cookie } : undefined,
    body: JSON.stringify(body),
  });
}

async function noContent(route: Route, cookie?: string) {
  await route.fulfill({
    status: 204,
    headers: cookie ? { "Set-Cookie": cookie } : undefined,
  });
}

export async function installMockAuthApi(
  context: BrowserContext,
  state: MockAuthState = createMockAuthState(),
): Promise<MockAuthApi> {
  const api: MockAuthApi = {
    state,
    requests: [],
    sessionGate: null,
    loginGate: null,
    registerGate: null,
    logoutGate: null,
    tasksGate: null,
    mutationGate: null,
    importGate: null,
    pomodoroGate: null,
    pomodoroGetGate: null,
    sessionFailuresRemaining: 0,
    themeGate: null,
    themeSessionExpiredRemaining: 0,
    themeFailuresRemaining: 0,
    themeNetworkFailuresRemaining: 0,
    themeAfterCommitFailuresRemaining: 0,
    logoutFailuresRemaining: 0,
    logoutNetworkFailuresRemaining: 0,
    tasksFailuresRemaining: 0,
    tasksNetworkFailuresRemaining: 0,
    mutationFailuresRemaining: 0,
    mutationNetworkFailuresRemaining: 0,
    mutationAfterCommitFailuresRemaining: 0,
    importFailuresRemaining: 0,
    importNetworkFailuresRemaining: 0,
    importAfterCommitFailuresRemaining: 0,
    pomodoroFailuresRemaining: 0,
    pomodoroNetworkFailuresRemaining: 0,
    pomodoroAfterCommitFailuresRemaining: 0,
    pomodoroGetFailuresRemaining: 0,
    loginOverrides: [],
    registerOverrides: [],
    logoutOverrides: [],
  };

  async function authorizedAccount(route: Route, cookieToken: string | undefined) {
    const userId = cookieToken ? state.sessions.get(cookieToken) : undefined;
    const account = [...state.accounts.values()].find((item) => item.id === userId);
    if (!cookieToken || !account) {
      await json(route, 401, errorBody("SESSION_REQUIRED", "Entre para continuar."));
      return null;
    }
    return account;
  }

  async function applyMutationFailure(route: Route, afterCommit: boolean): Promise<boolean> {
    if (!afterCommit) {
      if (api.mutationNetworkFailuresRemaining > 0) {
        api.mutationNetworkFailuresRemaining -= 1;
        await route.abort("failed");
        return true;
      }
      if (api.mutationFailuresRemaining > 0) {
        api.mutationFailuresRemaining -= 1;
        await json(route, 503, errorBody("UNAVAILABLE", "Serviço indisponível."));
        return true;
      }
      return false;
    }
    if (api.mutationAfterCommitFailuresRemaining > 0) {
      api.mutationAfterCommitFailuresRemaining -= 1;
      await route.abort("failed");
      return true;
    }
    return false;
  }

  async function applyImportFailure(route: Route, afterCommit: boolean): Promise<boolean> {
    if (!afterCommit) {
      if (api.importNetworkFailuresRemaining > 0) {
        api.importNetworkFailuresRemaining -= 1;
        await route.abort("failed");
        return true;
      }
      if (api.importFailuresRemaining > 0) {
        api.importFailuresRemaining -= 1;
        await json(route, 503, errorBody("UNAVAILABLE", "Serviço indisponível."));
        return true;
      }
      return false;
    }
    if (api.importAfterCommitFailuresRemaining > 0) {
      api.importAfterCommitFailuresRemaining -= 1;
      await route.abort("failed");
      return true;
    }
    return false;
  }

  async function applyPomodoroFailure(route: Route, afterCommit: boolean): Promise<boolean> {
    if (!afterCommit) {
      if (api.pomodoroNetworkFailuresRemaining > 0) {
        api.pomodoroNetworkFailuresRemaining -= 1;
        await route.abort("failed");
        return true;
      }
      if (api.pomodoroFailuresRemaining > 0) {
        api.pomodoroFailuresRemaining -= 1;
        await json(route, 503, errorBody("UNAVAILABLE", "Serviço indisponível."));
        return true;
      }
      return false;
    }
    if (api.pomodoroAfterCommitFailuresRemaining > 0) {
      api.pomodoroAfterCommitFailuresRemaining -= 1;
      await route.abort("failed");
      return true;
    }
    return false;
  }

  function isLegacyTaskList(value: unknown): value is MockTask[] {
    if (!Array.isArray(value)) {
      return false;
    }
    const seen = new Set<string>();
    for (const item of value) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return false;
      }
      const fields = item as Record<string, unknown>;
      if (Object.keys(fields).length !== 3) {
        return false;
      }
      const { id, title, column } = fields;
      if (
        typeof id !== "string" ||
        id.trim().length === 0 ||
        !isTitle(title) ||
        !isColumn(column) ||
        seen.has(id)
      ) {
        return false;
      }
      seen.add(id);
    }
    return true;
  }

  await context.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    let body: unknown = null;
    try {
      body = request.postDataJSON();
    } catch {
      body = null;
    }
    api.requests.push({ method, path, body });
    const cookieToken = readToken(request.headers().cookie);
    const fields = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;

    if (path === "/api/auth/session" && method === "GET") {
      const gate = api.sessionGate;
      if (gate) {
        await gate.promise;
      }
      if (api.sessionFailuresRemaining > 0) {
        api.sessionFailuresRemaining -= 1;
        await json(route, 503, errorBody("UNAVAILABLE", "Serviço indisponível."));
        return;
      }
      const userId = cookieToken ? state.sessions.get(cookieToken) : undefined;
      const account = [...state.accounts.values()].find((item) => item.id === userId);
      if (cookieToken && account) {
        await json(route, 200, { user: publicUser(account) }, sessionCookie(cookieToken));
        return;
      }
      await json(route, 401, errorBody("SESSION_REQUIRED", "Entre para continuar."));
      return;
    }

    if (path === "/api/auth/login" && method === "POST") {
      const gate = api.loginGate;
      if (gate) {
        await gate.promise;
      }
      const override = api.loginOverrides.shift();
      if (override) {
        await json(route, override.status, override.body);
        return;
      }
      const email = typeof fields.email === "string" ? fields.email.trim().toLowerCase() : "";
      const password = typeof fields.password === "string" ? fields.password : "";
      const account = state.accounts.get(email);
      if (!account || account.password !== password) {
        await json(route, 401, errorBody("INVALID_CREDENTIALS", "E-mail ou senha inválidos."));
        return;
      }
      const token = randomBytes(32).toString("base64url");
      state.sessions.set(token, account.id);
      await json(route, 200, { user: publicUser(account) }, sessionCookie(token));
      return;
    }

    if (path === "/api/auth/register" && method === "POST") {
      const gate = api.registerGate;
      if (gate) {
        await gate.promise;
      }
      const override = api.registerOverrides.shift();
      if (override) {
        await json(route, override.status, override.body);
        return;
      }
      const name = typeof fields.name === "string" ? fields.name.trim() : "";
      const email = typeof fields.email === "string" ? fields.email.trim().toLowerCase() : "";
      const password = fields.password;
      if (name.length === 0 || !name.isWellFormed()) {
        await json(route, 400, errorBody("VALIDATION", "Informe seu nome.", "name"));
        return;
      }
      if (email.length > 254 || !EMAIL_FORMAT.test(email) || !email.isWellFormed()) {
        await json(route, 400, errorBody("VALIDATION", "Informe um e-mail válido.", "email"));
        return;
      }
      if (!validPassword(password)) {
        await json(
          route,
          400,
          errorBody("VALIDATION", "Use uma senha de 15 a 128 caracteres.", "password"),
        );
        return;
      }
      if (state.accounts.has(email)) {
        await json(route, 409, errorBody("EMAIL_IN_USE", "Este e-mail já está em uso.", "email"));
        return;
      }
      const account: MockAccount = {
        id: randomUUID(),
        name,
        email,
        password,
        theme: null,
      };
      state.accounts.set(email, account);
      const token = randomBytes(32).toString("base64url");
      state.sessions.set(token, account.id);
      await json(route, 201, { user: publicUser(account) }, sessionCookie(token));
      return;
    }

    if (path === "/api/me/theme" && method === "PUT") {
      if (api.themeSessionExpiredRemaining > 0) {
        api.themeSessionExpiredRemaining -= 1;
        await json(route, 401, errorBody("SESSION_REQUIRED", "Entre para continuar."));
        return;
      }
      const account = await authorizedAccount(route, cookieToken);
      if (!account) {
        return;
      }
      const theme = fields.theme;
      if (Object.keys(fields).length !== 1 || (theme !== "light" && theme !== "dark")) {
        await json(route, 400, errorBody("VALIDATION", "Informe um tema válido.", "theme"));
        return;
      }
      const themeGate = api.themeGate;
      if (themeGate) {
        await themeGate.promise;
      }
      if (api.themeNetworkFailuresRemaining > 0) {
        api.themeNetworkFailuresRemaining -= 1;
        await route.abort("failed");
        return;
      }
      if (api.themeFailuresRemaining > 0) {
        api.themeFailuresRemaining -= 1;
        await json(route, 503, errorBody("UNAVAILABLE", "Serviço indisponível."));
        return;
      }
      account.theme = theme;
      if (api.themeAfterCommitFailuresRemaining > 0) {
        api.themeAfterCommitFailuresRemaining -= 1;
        await route.abort("failed");
        return;
      }
      await json(route, 200, { theme: account.theme });
      return;
    }

    if (path === "/api/auth/logout" && method === "POST") {
      const gate = api.logoutGate;
      if (gate) {
        await gate.promise;
      }
      const override = api.logoutOverrides.shift();
      if (override) {
        await json(route, override.status, override.body);
        return;
      }
      if (api.logoutNetworkFailuresRemaining > 0) {
        api.logoutNetworkFailuresRemaining -= 1;
        await route.abort("failed");
        return;
      }
      if (api.logoutFailuresRemaining > 0) {
        api.logoutFailuresRemaining -= 1;
        await json(route, 503, errorBody("UNAVAILABLE", "Serviço indisponível."));
        return;
      }
      if (cookieToken) {
        state.sessions.delete(cookieToken);
      }
      await noContent(route, expiredCookie());
      return;
    }

    if (path === "/api/tasks" && method === "GET") {
      const tasksGate = api.tasksGate;
      if (tasksGate) {
        await tasksGate.promise;
      }
      if (api.tasksNetworkFailuresRemaining > 0) {
        api.tasksNetworkFailuresRemaining -= 1;
        await route.abort("failed");
        return;
      }
      if (api.tasksFailuresRemaining > 0) {
        api.tasksFailuresRemaining -= 1;
        await json(route, 503, errorBody("UNAVAILABLE", "Serviço indisponível."));
        return;
      }
      const account = await authorizedAccount(route, cookieToken);
      if (!account) {
        return;
      }
      const tasks = [...(state.boards.get(account.id) ?? [])].sort(
        (left, right) => COLUMNS.indexOf(left.column) - COLUMNS.indexOf(right.column),
      );
      await json(route, 200, {
        tasks: tasks.map(publicTask),
      });
      return;
    }

    if (path === "/api/tasks" && method === "POST") {
      const mutationGate = api.mutationGate;
      if (mutationGate) {
        await mutationGate.promise;
      }
      const account = await authorizedAccount(route, cookieToken);
      if (!account) {
        return;
      }
      const { operationId } = fields;
      const allowedKeys = ["operationId", "title", "description", "priority", "label"];
      if (!isUuid(operationId) || Object.keys(fields).some((key) => !allowedKeys.includes(key))) {
        await json(route, 400, errorBody("VALIDATION", "Dados inválidos."));
        return;
      }
      const details = parseTaskDetails(fields, false);
      if (!details) {
        await json(route, 400, errorBody("VALIDATION", "Dados inválidos."));
        return;
      }
      const simple =
        details.description === null && details.priority === null && details.label === null;
      const requestHash = JSON.stringify(
        simple ? { kind: "create", title: details.title } : { kind: "create", ...details },
      );
      const operationKey = `${account.id}:${operationId}`;
      const previous = state.operations.get(operationKey);
      if (previous) {
        if (previous.requestHash !== requestHash) {
          await json(
            route,
            409,
            errorBody("OPERATION_CONFLICT", "Esta operação já foi usada com outros dados."),
          );
          return;
        }
        if (await applyMutationFailure(route, true)) {
          return;
        }
        await json(route, 201, previous.result);
        return;
      }
      if (await applyMutationFailure(route, false)) {
        return;
      }
      const task: MockTask = { id: randomUUID(), ...details, column: "backlog" };
      state.boards.set(account.id, [...(state.boards.get(account.id) ?? []), task]);
      const result = { task: publicTask(task) };
      state.operations.set(operationKey, { requestHash, result });
      if (await applyMutationFailure(route, true)) {
        return;
      }
      await json(route, 201, result);
      return;
    }

    if (path === "/api/tasks/import" && method === "POST") {
      const importGate = api.importGate;
      if (importGate) {
        await importGate.promise;
      }
      const account = await authorizedAccount(route, cookieToken);
      if (!account) {
        return;
      }
      const { operationId, tasks } = fields;
      if (Object.keys(fields).length !== 2 || !isUuid(operationId) || !isLegacyTaskList(tasks)) {
        await json(route, 400, errorBody("VALIDATION", "Dados inválidos."));
        return;
      }
      const requestHash = JSON.stringify({ kind: "import", tasks });
      const operationKey = `${account.id}:${operationId}`;
      const previous = state.operations.get(operationKey);
      if (previous) {
        if (previous.requestHash !== requestHash) {
          await json(
            route,
            409,
            errorBody("OPERATION_CONFLICT", "Esta operação já foi usada com outros dados."),
          );
          return;
        }
        if (await applyImportFailure(route, true)) {
          return;
        }
        await json(route, 200, previous.result);
        return;
      }
      if (await applyImportFailure(route, false)) {
        return;
      }
      const imported: MockTask[] = [];
      for (const column of COLUMNS) {
        for (const task of tasks) {
          if (task.column === column) {
            imported.push({
              id: randomUUID(),
              title: task.title.trim(),
              column,
              description: null,
              priority: null,
              label: null,
            });
          }
        }
      }
      state.boards.set(account.id, [...(state.boards.get(account.id) ?? []), ...imported]);
      const result = { imported: imported.length };
      state.operations.set(operationKey, { requestHash, result });
      if (await applyImportFailure(route, true)) {
        return;
      }
      await json(route, 200, result);
      return;
    }

    const detailsMatch = /^\/api\/tasks\/([^/]+)\/details$/u.exec(path);
    if (detailsMatch && method === "PUT") {
      const mutationGate = api.mutationGate;
      if (mutationGate) {
        await mutationGate.promise;
      }
      const account = await authorizedAccount(route, cookieToken);
      if (!account) {
        return;
      }
      const id = decodeURIComponent(detailsMatch[1] ?? "").toLowerCase();
      const { operationId } = fields;
      if (
        !isUuid(operationId) ||
        Object.keys(fields).length !== 5 ||
        Object.keys(fields).some(
          (key) => !["operationId", "title", "description", "priority", "label"].includes(key),
        )
      ) {
        await json(route, 400, errorBody("VALIDATION", "Dados inválidos."));
        return;
      }
      if (!isUuid(id)) {
        await json(route, 404, errorBody("TASK_NOT_FOUND", "Tarefa não encontrada."));
        return;
      }
      const details = parseTaskDetails(fields, true);
      if (!details) {
        await json(route, 400, errorBody("VALIDATION", "Dados inválidos."));
        return;
      }
      const requestHash = JSON.stringify({ kind: "edit", id, ...details });
      const operationKey = `${account.id}:${operationId}`;
      const previous = state.operations.get(operationKey);
      if (previous) {
        if (previous.requestHash !== requestHash) {
          await json(
            route,
            409,
            errorBody("OPERATION_CONFLICT", "Esta operação já foi usada com outros dados."),
          );
          return;
        }
        if (await applyMutationFailure(route, true)) {
          return;
        }
        await json(route, 200, previous.result);
        return;
      }
      if (await applyMutationFailure(route, false)) {
        return;
      }
      const board = state.boards.get(account.id) ?? [];
      const current = board.find((task) => task.id.toLowerCase() === id);
      if (!current) {
        await json(route, 404, errorBody("TASK_NOT_FOUND", "Tarefa não encontrada."));
        return;
      }
      const updated: MockTask = { ...current, ...details };
      state.boards.set(
        account.id,
        board.map((task) => (task.id === current.id ? updated : task)),
      );
      const result = { task: publicTask(updated) };
      state.operations.set(operationKey, { requestHash, result });
      if (await applyMutationFailure(route, true)) {
        return;
      }
      await json(route, 200, result);
      return;
    }

    const taskMatch = /^\/api\/tasks\/([^/]+)$/u.exec(path);
    if (taskMatch && method === "DELETE") {
      const mutationGate = api.mutationGate;
      if (mutationGate) {
        await mutationGate.promise;
      }
      const account = await authorizedAccount(route, cookieToken);
      if (!account) {
        return;
      }
      const id = decodeURIComponent(taskMatch[1] ?? "").toLowerCase();
      const { operationId } = fields;
      if (!isUuid(operationId) || Object.keys(fields).length !== 1) {
        await json(route, 400, errorBody("VALIDATION", "Dados inválidos."));
        return;
      }
      if (!isUuid(id)) {
        await json(route, 404, errorBody("TASK_NOT_FOUND", "Tarefa não encontrada."));
        return;
      }
      const requestHash = JSON.stringify({ kind: "delete", id });
      const operationKey = `${account.id}:${operationId}`;
      const previous = state.operations.get(operationKey);
      if (previous) {
        if (previous.requestHash !== requestHash) {
          await json(
            route,
            409,
            errorBody("OPERATION_CONFLICT", "Esta operação já foi usada com outros dados."),
          );
          return;
        }
        if (await applyMutationFailure(route, true)) {
          return;
        }
        await json(route, 200, previous.result);
        return;
      }
      if (await applyMutationFailure(route, false)) {
        return;
      }
      const board = state.boards.get(account.id) ?? [];
      const current = board.find((task) => task.id.toLowerCase() === id);
      if (!current) {
        await json(route, 404, errorBody("TASK_NOT_FOUND", "Tarefa não encontrada."));
        return;
      }
      state.boards.set(
        account.id,
        board.filter((task) => task.id !== current.id),
      );
      const pomodoro = accountPomodoro(state, account);
      if (pomodoro.timers.delete(current.id)) {
        pomodoro.revision += 1n;
      }
      const result = { deletedId: current.id };
      state.operations.set(operationKey, { requestHash, result });
      if (await applyMutationFailure(route, true)) {
        return;
      }
      await json(route, 200, result);
      return;
    }

    if (taskMatch && method === "PATCH") {
      const mutationGate = api.mutationGate;
      if (mutationGate) {
        await mutationGate.promise;
      }
      const account = await authorizedAccount(route, cookieToken);
      if (!account) {
        return;
      }
      const id = decodeURIComponent(taskMatch[1] ?? "").toLowerCase();
      const { operationId, column } = fields;
      if (!isUuid(operationId) || !isColumn(column) || Object.keys(fields).length !== 2) {
        await json(route, 400, errorBody("VALIDATION", "Dados inválidos."));
        return;
      }
      if (!isUuid(id)) {
        await json(route, 404, errorBody("TASK_NOT_FOUND", "Tarefa não encontrada."));
        return;
      }
      const requestHash = JSON.stringify({ kind: "move", id, column });
      const operationKey = `${account.id}:${operationId}`;
      const previous = state.operations.get(operationKey);
      if (previous) {
        if (previous.requestHash !== requestHash) {
          await json(
            route,
            409,
            errorBody("OPERATION_CONFLICT", "Esta operação já foi usada com outros dados."),
          );
          return;
        }
        if (await applyMutationFailure(route, true)) {
          return;
        }
        await json(route, 200, previous.result);
        return;
      }
      const board = state.boards.get(account.id) ?? [];
      const current = board.find((task) => task.id.toLowerCase() === id);
      if (!current) {
        await json(route, 404, errorBody("TASK_NOT_FOUND", "Tarefa não encontrada."));
        return;
      }
      if (
        current.column !== column &&
        column === "today" &&
        board.filter((task) => task.column === "today").length >= 3
      ) {
        await json(
          route,
          409,
          errorBody(
            "TODAY_LIMIT_REACHED",
            "Hoje atingiu o limite de 3 tarefas. Mova ou conclua uma tarefa antes de adicionar outra.",
          ),
        );
        return;
      }
      if (await applyMutationFailure(route, false)) {
        return;
      }
      const moved: MockTask = { ...current, column };
      state.boards.set(
        account.id,
        current.column === column
          ? board
          : [...board.filter((task) => task.id !== current.id), moved],
      );
      const result = { task: publicTask(moved) };
      state.operations.set(operationKey, { requestHash, result });
      if (await applyMutationFailure(route, true)) {
        return;
      }
      await json(route, 200, result);
      return;
    }

    if (path === "/api/pomodoro" && method === "GET") {
      const getGate = api.pomodoroGetGate;
      if (getGate) {
        await getGate.promise;
      }
      if (api.pomodoroGetFailuresRemaining > 0) {
        api.pomodoroGetFailuresRemaining -= 1;
        await json(route, 503, errorBody("UNAVAILABLE", "Serviço indisponível."));
        return;
      }
      const account = await authorizedAccount(route, cookieToken);
      if (!account) {
        return;
      }
      await json(route, 200, pomodoroSnapshot(state, account));
      return;
    }

    if (path === "/api/pomodoro" && method === "POST") {
      const pomodoroGate = api.pomodoroGate;
      api.pomodoroGate = null;
      if (pomodoroGate) {
        await pomodoroGate.promise;
      }
      const account = await authorizedAccount(route, cookieToken);
      if (!account) {
        return;
      }
      const { operationId, taskId, revision, action } = fields;
      if (
        Object.keys(fields).length !== 4 ||
        !isUuid(operationId) ||
        !isUuid(taskId) ||
        typeof revision !== "string" ||
        !/^(0|[1-9]\d{0,18})$/u.test(revision) ||
        !isPomodoroAction(action)
      ) {
        await json(route, 400, errorBody("VALIDATION", "Dados inválidos."));
        return;
      }
      const target = taskId.toLowerCase();
      const requestHash = JSON.stringify({ kind: "pomodoro", taskId: target, revision, action });
      const operationKey = `${account.id}:${operationId}`;
      const previous = state.operations.get(operationKey);
      const pomodoro = accountPomodoro(state, account);
      const respond = async (receipt: { readonly pausedTaskId?: string }, includeTask: boolean) => {
        const current = pomodoroSnapshot(state, account);
        const withPaused =
          receipt.pausedTaskId === undefined
            ? current
            : { ...current, pausedTaskId: receipt.pausedTaskId };
        if (!includeTask) {
          await json(route, 200, withPaused);
          return;
        }
        // Replay projeta a tarefa atual da base, nunca o histórico do recibo.
        const currentTask = (state.boards.get(account.id) ?? []).find((item) => item.id === target);
        await json(route, 200, {
          ...withPaused,
          task: currentTask ? publicTask(currentTask) : null,
        });
      };
      if (previous) {
        if (previous.requestHash !== requestHash) {
          await json(
            route,
            409,
            errorBody("OPERATION_CONFLICT", "Esta operação já foi usada com outros dados."),
          );
          return;
        }
        if (await applyPomodoroFailure(route, true)) {
          return;
        }
        const receipt = previous.result as { readonly pausedTaskId?: string };
        await respond(receipt, action === "startFocus");
        return;
      }
      if (await applyPomodoroFailure(route, false)) {
        return;
      }
      const board = state.boards.get(account.id) ?? [];
      const task = board.find((item) => item.id === target);
      if (!task) {
        await json(route, 404, errorBody("TASK_NOT_FOUND", "Tarefa não encontrada."));
        return;
      }
      if (pomodoro.revision.toString() !== revision) {
        await json(route, 409, errorBody("TIMER_STALE", "O timer mudou. Atualize para continuar."));
        return;
      }
      const running = [...pomodoro.timers.values()].find((timer) => timer.state === "running");
      if (running && timerRemaining(running) === 0 && action !== "complete") {
        await json(
          route,
          409,
          errorBody("TIMER_DUE", "Conclua o timer vencido antes de continuar."),
        );
        return;
      }
      const timer = pomodoro.timers.get(target);
      let pausedTaskId: string | undefined;
      const setRunning = (id: string, mode: MockTimerMode, remainingMs: number) => {
        if (running && running.taskId !== id) {
          pomodoro.timers.set(running.taskId, {
            ...running,
            state: "paused",
            endsAt: null,
            remainingMs: timerRemaining(running),
          });
          pausedTaskId = running.taskId;
        }
        const currentTask = board.find((item) => item.id === id);
        pomodoro.timers.set(id, {
          taskId: id,
          mode,
          state: "running",
          remainingMs: 0,
          endsAt: Date.now() + remainingMs,
          focusCycles: currentTask?.focusCycles ?? 0,
        });
      };
      if (action === "startFocus") {
        if (timer && timer.state !== "finished") {
          await json(
            route,
            409,
            errorBody("TIMER_STALE", "O timer mudou. Atualize para continuar."),
          );
          return;
        }
        if (task.column !== "today" && task.column !== "doing") {
          await json(
            route,
            409,
            errorBody("TIMER_STALE", "O timer mudou. Atualize para continuar."),
          );
          return;
        }
        setRunning(target, "focus", POMODORO_DURATIONS.focus);
        if (task.column === "today") {
          state.boards.set(account.id, [
            ...board.filter((item) => item.id !== target),
            { ...task, column: "doing" },
          ]);
        }
      } else if (action === "startBreak") {
        if (timer?.mode !== "focus" || timer.state !== "finished") {
          await json(
            route,
            409,
            errorBody("TIMER_STALE", "O timer mudou. Atualize para continuar."),
          );
          return;
        }
        setRunning(target, "break", POMODORO_DURATIONS.break);
      } else if (action === "resume") {
        if (timer?.state !== "paused") {
          await json(
            route,
            409,
            errorBody("TIMER_STALE", "O timer mudou. Atualize para continuar."),
          );
          return;
        }
        setRunning(target, timer.mode, timer.remainingMs);
      } else if (action === "pause") {
        if (timer?.state !== "running") {
          await json(
            route,
            409,
            errorBody("TIMER_STALE", "O timer mudou. Atualize para continuar."),
          );
          return;
        }
        pomodoro.timers.set(target, {
          ...timer,
          state: "paused",
          endsAt: null,
          remainingMs: timerRemaining(timer),
        });
      } else if (action === "reset") {
        const mode = timer?.mode ?? "focus";
        pomodoro.timers.set(target, {
          taskId: target,
          mode,
          state: "paused",
          remainingMs: POMODORO_DURATIONS[mode],
          endsAt: null,
          focusCycles: task.focusCycles ?? 0,
        });
      } else {
        if (timer?.state !== "running" || timerRemaining(timer) > 0) {
          await json(
            route,
            409,
            errorBody("TIMER_STALE", "O timer mudou. Atualize para continuar."),
          );
          return;
        }
        pomodoro.timers.set(target, {
          ...timer,
          state: "finished",
          endsAt: null,
          remainingMs: 0,
        });
        if (timer.mode === "focus") {
          const cycles = (task.focusCycles ?? 0) + 1;
          state.boards.set(
            account.id,
            board.map((item) => (item.id === target ? { ...item, focusCycles: cycles } : item)),
          );
          pomodoro.timers.set(target, {
            ...(pomodoro.timers.get(target) as MockPomodoroTimer),
            focusCycles: cycles,
          });
        }
      }
      pomodoro.revision += 1n;
      state.operations.set(operationKey, {
        requestHash,
        result: pausedTaskId === undefined ? {} : { pausedTaskId },
      });
      if (await applyPomodoroFailure(route, true)) {
        return;
      }
      await respond(pausedTaskId === undefined ? {} : { pausedTaskId }, action === "startFocus");
      return;
    }

    await json(route, 404, errorBody("NOT_FOUND", "Rota não encontrada."));
  });

  return api;
}
