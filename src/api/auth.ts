import { type ApiRequestOptions, type ApiResult, apiRequest } from "./client";
import type { User } from "./types";

export interface LoginInput {
  readonly email: string;
  readonly password: string;
}

export interface RegisterInput {
  readonly name: string;
  readonly email: string;
  readonly password: string;
}

export function isUser(value: unknown): value is User {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    candidate.id.length > 0 &&
    typeof candidate.name === "string" &&
    typeof candidate.email === "string" &&
    (candidate.theme === null || candidate.theme === "light" || candidate.theme === "dark")
  );
}

function withUser(result: ApiResult<unknown>): ApiResult<{ user: User }> {
  if (!result.ok) {
    return result;
  }
  const data = result.data;
  if (typeof data !== "object" || data === null) {
    return {
      ok: false,
      status: result.status,
      code: "INVALID_RESPONSE",
      message: "Resposta inválida do servidor.",
      networkError: false,
      aborted: false,
    };
  }
  const user = (data as { user?: unknown }).user;
  if (!isUser(user)) {
    return {
      ok: false,
      status: result.status,
      code: "INVALID_RESPONSE",
      message: "Resposta inválida do servidor.",
      networkError: false,
      aborted: false,
    };
  }
  return { ok: true, status: result.status, data: { user } };
}

export async function getSession(signal?: AbortSignal): Promise<ApiResult<{ user: User }>> {
  return withUser(await apiRequest<unknown>("/api/auth/session", { signal }));
}

export async function login(
  input: LoginInput,
  signal?: AbortSignal,
): Promise<ApiResult<{ user: User }>> {
  const options: ApiRequestOptions = { method: "POST", body: input, signal };
  return withUser(await apiRequest<unknown>("/api/auth/login", options));
}

export async function register(
  input: RegisterInput,
  signal?: AbortSignal,
): Promise<ApiResult<{ user: User }>> {
  const options: ApiRequestOptions = { method: "POST", body: input, signal };
  return withUser(await apiRequest<unknown>("/api/auth/register", options));
}

export async function logout(signal?: AbortSignal): Promise<ApiResult<void>> {
  return apiRequest<void>("/api/auth/logout", { method: "POST", body: {}, signal });
}
