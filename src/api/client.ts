import type { ApiErrorPayload } from "./types";

export type ApiSuccess<T> = {
  readonly ok: true;
  readonly status: number;
  readonly data: T;
};

export type ApiFailure = {
  readonly ok: false;
  readonly status: number | null;
  readonly code: string;
  readonly message: string;
  readonly field?: string;
  readonly networkError: boolean;
  readonly aborted: boolean;
};

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

export interface ApiRequestOptions {
  readonly method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  readonly body?: unknown;
  readonly signal?: AbortSignal;
}

function isErrorPayload(value: unknown): value is ApiErrorPayload {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const error = (value as { error?: unknown }).error;
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const candidate = error as { code?: unknown; message?: unknown; field?: unknown };
  return (
    typeof candidate.code === "string" &&
    typeof candidate.message === "string" &&
    (candidate.field === undefined || typeof candidate.field === "string")
  );
}

function failure(status: number | null, code: string, message: string): ApiFailure {
  return { ok: false, status, code, message, networkError: status === null, aborted: false };
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResult<T>> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  let body: string | undefined;
  if (method !== "GET") {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body ?? {});
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers,
      body,
      credentials: "same-origin",
      cache: "no-store",
      signal: options.signal,
    });
  } catch {
    if (options.signal?.aborted) {
      return {
        ok: false,
        status: null,
        code: "ABORTED",
        message: "Requisição cancelada.",
        networkError: false,
        aborted: true,
      };
    }
    return failure(null, "NETWORK_ERROR", "Não foi possível conectar ao servidor.");
  }

  if (response.status === 204) {
    return { ok: true, status: 204, data: undefined as T };
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (response.ok) {
    if (payload === null) {
      return failure(response.status, "INVALID_RESPONSE", "Resposta inválida do servidor.");
    }
    return { ok: true, status: response.status, data: payload as T };
  }

  if (isErrorPayload(payload)) {
    return {
      ok: false,
      status: response.status,
      code: payload.error.code,
      message: payload.error.message,
      field: payload.error.field,
      networkError: false,
      aborted: false,
    };
  }

  return failure(response.status, "INTERNAL", "Não foi possível concluir a solicitação.");
}
