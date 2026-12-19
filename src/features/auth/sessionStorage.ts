export const LOGOUT_PENDING_KEY = "kanban.auth.logout-pending";
export const AUTH_CHANNEL_NAME = "kanban-auth-v1";

export type AuthBroadcast =
  | { readonly type: "logout" }
  | { readonly type: "logout-complete" }
  | { readonly type: "logout-failed"; readonly message: string }
  | { readonly type: "session-changed" };

export function isLogoutPending(): boolean {
  try {
    return window.localStorage.getItem(LOGOUT_PENDING_KEY) !== null;
  } catch {
    return false;
  }
}

export function markLogoutPending(): void {
  try {
    window.localStorage.setItem(LOGOUT_PENDING_KEY, "1");
  } catch {
    // Sem armazenamento local, a saída pendente continua bloqueada apenas nesta aba.
  }
}

export function clearLogoutPending(): void {
  try {
    window.localStorage.removeItem(LOGOUT_PENDING_KEY);
  } catch {
    // A marca já não podia ser lida; nada a limpar.
  }
}

export function isAuthBroadcast(value: unknown): value is AuthBroadcast {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as { type?: unknown; message?: unknown };
  return (
    candidate.type === "logout" ||
    candidate.type === "logout-complete" ||
    candidate.type === "session-changed" ||
    (candidate.type === "logout-failed" && typeof candidate.message === "string")
  );
}
