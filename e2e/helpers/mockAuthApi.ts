import { randomBytes, randomUUID } from "node:crypto";
import type { BrowserContext, Route } from "@playwright/test";

export interface MockAccount {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly password: string;
  readonly theme: null;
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
}

export function createMockAuthState(accounts: readonly MockAccount[] = []): MockAuthState {
  return {
    accounts: new Map(accounts.map((account) => [account.email, account])),
    sessions: new Map(),
  };
}

export function mockAccount(
  name: string,
  email: string,
  password = "uma senha bem longa",
): MockAccount {
  return { id: randomUUID(), name, email, password, theme: null };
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
  sessionFailuresRemaining: number;
  logoutFailuresRemaining: number;
  logoutNetworkFailuresRemaining: number;
  readonly loginOverrides: QueuedResponse[];
  readonly registerOverrides: QueuedResponse[];
  readonly logoutOverrides: QueuedResponse[];
}

const COOKIE_NAME = "kanban_session";
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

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
    sessionFailuresRemaining: 0,
    logoutFailuresRemaining: 0,
    logoutNetworkFailuresRemaining: 0,
    loginOverrides: [],
    registerOverrides: [],
    logoutOverrides: [],
  };

  await context.route("**/api/auth/**", async (route) => {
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

    await json(route, 404, errorBody("NOT_FOUND", "Rota não encontrada."));
  });

  return api;
}
