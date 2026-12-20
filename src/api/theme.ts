import { isTheme } from "../theme/theme";
import { type ApiResult, apiRequest } from "./client";
import type { Theme } from "./types";

export interface ThemePayload {
  readonly theme: Theme;
}

export async function saveTheme(
  theme: Theme,
  signal?: AbortSignal,
): Promise<ApiResult<ThemePayload>> {
  const result = await apiRequest<unknown>("/api/me/theme", {
    method: "PUT",
    body: { theme },
    signal,
  });
  if (!result.ok) {
    return result;
  }
  const data = result.data;
  if (
    typeof data !== "object" ||
    data === null ||
    Array.isArray(data) ||
    Object.keys(data).length !== 1 ||
    !isTheme((data as { theme?: unknown }).theme)
  ) {
    return {
      ok: false,
      status: result.status,
      code: "INVALID_RESPONSE",
      message: "Resposta inválida do servidor.",
      networkError: false,
      aborted: false,
    };
  }
  return {
    ok: true,
    status: result.status,
    data: { theme: (data as { theme: Theme }).theme },
  };
}
