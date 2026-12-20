import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { getSession, logout } from "../../api/auth";
import { saveTheme } from "../../api/theme";
import type { Theme, User } from "../../api/types";
import {
  applyTheme,
  systemTheme as readSystemTheme,
  subscribeSystemTheme,
} from "../../theme/theme";
import { Board } from "../board/Board";
import { ThemeToggle } from "../theme/ThemeToggle";
import { AuthLayout } from "./AuthLayout";
import { AuthScreen } from "./AuthScreen";
import { MESSAGES } from "./messages";
import {
  AUTH_CHANNEL_NAME,
  type AuthBroadcast,
  clearLogoutPending,
  isAuthBroadcast,
  isLogoutPending,
  LOGOUT_PENDING_KEY,
  markLogoutPending,
} from "./sessionStorage";

type AuthState =
  | { readonly kind: "checking" }
  | { readonly kind: "check-error" }
  | {
      readonly kind: "logged-out";
      readonly notice: string | null;
      readonly noticeTone: "success" | "neutral";
      readonly pendingLogout: boolean;
      readonly loggingOut: boolean;
      readonly logoutError: string | null;
    }
  | { readonly kind: "authenticated"; readonly user: User };

function loggedOutState(
  overrides: Partial<Extract<AuthState, { kind: "logged-out" }>> = {},
): Extract<AuthState, { kind: "logged-out" }> {
  return {
    kind: "logged-out",
    notice: null,
    noticeTone: "success",
    pendingLogout: false,
    loggingOut: false,
    logoutError: null,
    ...overrides,
  };
}

export function App() {
  const [state, setState] = useState<AuthState>({ kind: "checking" });
  const [refreshToken, setRefreshToken] = useState(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const generationRef = useRef(0);
  const checkAbortRef = useRef<AbortController | null>(null);
  const logoutAbortRef = useRef<AbortController | null>(null);
  const revalidatingRef = useRef(false);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const mountedRef = useRef(true);
  const [systemTheme, setSystemTheme] = useState<Theme>(() => readSystemTheme());
  const [themePreview, setThemePreview] = useState<Theme | null>(null);
  const [themeSaving, setThemeSaving] = useState(false);
  const [themeError, setThemeError] = useState<string | null>(null);
  const [themeRetry, setThemeRetry] = useState<Theme | null>(null);
  const themeAbortRef = useRef<AbortController | null>(null);
  const themeSavingRef = useRef(false);
  const themePreviewRef = useRef<Theme | null>(themePreview);
  themePreviewRef.current = themePreview;

  const confirmedTheme: Theme | null = state.kind === "authenticated" ? state.user.theme : null;
  const effectiveTheme: Theme = themePreview ?? confirmedTheme ?? systemTheme;

  const resetThemeOverride = useCallback(() => {
    themeAbortRef.current?.abort();
    themeAbortRef.current = null;
    themeSavingRef.current = false;
    setThemeSaving(false);
    setThemePreview(null);
    setThemeError(null);
    setThemeRetry(null);
  }, []);

  const broadcast = useCallback((message: AuthBroadcast) => {
    try {
      channelRef.current?.postMessage(message);
    } catch {
      // Sem BroadcastChannel disponível, as outras abas revalidam ao voltar ao foco.
    }
  }, []);

  const runSessionCheck = useCallback(async () => {
    const generation = ++generationRef.current;
    checkAbortRef.current?.abort();
    const controller = new AbortController();
    checkAbortRef.current = controller;
    setState({ kind: "checking" });

    const result = await getSession(controller.signal);
    if (!mountedRef.current || generation !== generationRef.current) {
      return;
    }
    if (result.ok) {
      setState({ kind: "authenticated", user: result.data.user });
      setRefreshToken((value) => value + 1);
      return;
    }
    if (result.aborted) {
      return;
    }
    if (result.status === 401) {
      resetThemeOverride();
      setState(loggedOutState());
      return;
    }
    setState({ kind: "check-error" });
  }, [resetThemeOverride]);

  const performLogout = useCallback(
    async (generation: number) => {
      logoutAbortRef.current?.abort();
      const controller = new AbortController();
      logoutAbortRef.current = controller;
      markLogoutPending();

      const result = await logout(controller.signal);
      if (!mountedRef.current || generation !== generationRef.current) {
        return;
      }
      if (result.ok || result.status === 401) {
        clearLogoutPending();
        resetThemeOverride();
        broadcast({ type: "logout-complete" });
        setState(loggedOutState({ notice: MESSAGES.logoutSuccess }));
        return;
      }
      if (result.aborted) {
        return;
      }
      broadcast({ type: "logout-failed", message: MESSAGES.logoutError });
      setState(loggedOutState({ pendingLogout: true, logoutError: MESSAGES.logoutError }));
    },
    [broadcast, resetThemeOverride],
  );

  const handleLogout = useCallback(() => {
    if (stateRef.current.kind !== "authenticated") {
      return;
    }
    const generation = ++generationRef.current;
    checkAbortRef.current?.abort();
    resetThemeOverride();
    markLogoutPending();
    broadcast({ type: "logout" });
    setState(loggedOutState({ pendingLogout: true, loggingOut: true }));
    void performLogout(generation);
  }, [broadcast, performLogout, resetThemeOverride]);

  const handleRetryLogout = useCallback(() => {
    const current = stateRef.current;
    if (current.kind !== "logged-out" || current.loggingOut) {
      return;
    }
    const generation = ++generationRef.current;
    checkAbortRef.current?.abort();
    resetThemeOverride();
    markLogoutPending();
    broadcast({ type: "logout" });
    setState(loggedOutState({ pendingLogout: true, loggingOut: true }));
    void performLogout(generation);
  }, [broadcast, performLogout, resetThemeOverride]);

  const handleAuthenticated = useCallback(
    (user: User) => {
      const current = stateRef.current;
      if (isLogoutPending() || (current.kind === "logged-out" && current.pendingLogout)) {
        setState(loggedOutState({ pendingLogout: true, logoutError: MESSAGES.logoutError }));
        return;
      }
      generationRef.current += 1;
      resetThemeOverride();
      setState({ kind: "authenticated", user });
      setRefreshToken((value) => value + 1);
      broadcast({ type: "session-changed" });
    },
    [broadcast, resetThemeOverride],
  );

  const handleRemoteLogout = useCallback(() => {
    generationRef.current += 1;
    checkAbortRef.current?.abort();
    logoutAbortRef.current?.abort();
    resetThemeOverride();
    markLogoutPending();
    setState(loggedOutState({ pendingLogout: true, loggingOut: true }));
  }, [resetThemeOverride]);

  const handleBroadcastMessage = useCallback(
    (message: AuthBroadcast) => {
      if (message.type === "logout") {
        handleRemoteLogout();
        return;
      }
      if (message.type === "logout-complete") {
        const current = stateRef.current;
        if (current.kind === "logged-out" && !isLogoutPending()) {
          setState(loggedOutState({ notice: MESSAGES.logoutSuccess }));
        }
        return;
      }
      if (message.type === "logout-failed") {
        if (stateRef.current.kind === "logged-out") {
          setState(loggedOutState({ pendingLogout: true, logoutError: message.message }));
        }
        return;
      }
      if (isLogoutPending()) {
        generationRef.current += 1;
        resetThemeOverride();
        setState(loggedOutState({ pendingLogout: true, logoutError: MESSAGES.logoutError }));
        return;
      }
      void runSessionCheck();
    },
    [handleRemoteLogout, resetThemeOverride, runSessionCheck],
  );

  const revalidateSession = useCallback(async () => {
    if (stateRef.current.kind !== "authenticated" || revalidatingRef.current) {
      return;
    }
    if (isLogoutPending()) {
      generationRef.current += 1;
      checkAbortRef.current?.abort();
      resetThemeOverride();
      setState(loggedOutState({ pendingLogout: true, logoutError: MESSAGES.logoutError }));
      return;
    }

    revalidatingRef.current = true;
    const generation = generationRef.current;
    const result = await getSession();
    revalidatingRef.current = false;
    if (!mountedRef.current || generation !== generationRef.current) {
      return;
    }
    const latest = stateRef.current;
    if (latest.kind !== "authenticated") {
      return;
    }
    if (result.ok) {
      setRefreshToken((value) => value + 1);
      const next = result.data.user;
      if (next.id !== latest.user.id) {
        generationRef.current += 1;
        checkAbortRef.current?.abort();
        resetThemeOverride();
        setState({ kind: "authenticated", user: next });
        return;
      }
      if (
        next.name !== latest.user.name ||
        next.email !== latest.user.email ||
        next.theme !== latest.user.theme
      ) {
        setState({ kind: "authenticated", user: next });
      }
      return;
    }
    if (result.status === 401) {
      generationRef.current += 1;
      resetThemeOverride();
      setState(loggedOutState({ notice: MESSAGES.sessionExpired, noticeTone: "neutral" }));
    }
  }, [resetThemeOverride]);

  const handleSessionExpired = useCallback(() => {
    generationRef.current += 1;
    checkAbortRef.current?.abort();
    logoutAbortRef.current?.abort();
    resetThemeOverride();
    setState(loggedOutState({ notice: MESSAGES.sessionExpired, noticeTone: "neutral" }));
  }, [resetThemeOverride]);

  const handleThemeError = useCallback((message: string, retryTheme: Theme) => {
    setThemeSaving(false);
    themeSavingRef.current = false;
    setThemePreview(null);
    setThemeError(message);
    setThemeRetry(retryTheme);
  }, []);

  const saveThemeChoice = useCallback(
    async (target: Theme) => {
      if (themeSavingRef.current) {
        return;
      }
      if (stateRef.current.kind !== "authenticated") {
        return;
      }
      const generation = generationRef.current;
      const userId = stateRef.current.user.id;
      themeSavingRef.current = true;
      themeAbortRef.current?.abort();
      const controller = new AbortController();
      themeAbortRef.current = controller;
      setThemeSaving(true);
      setThemeError(null);
      setThemeRetry(null);
      setThemePreview(target);

      const result = await saveTheme(target, controller.signal);
      if (!mountedRef.current || generation !== generationRef.current) {
        return;
      }
      const latest = stateRef.current;
      if (latest.kind !== "authenticated" || latest.user.id !== userId) {
        return;
      }
      if (!result.ok && result.aborted) {
        themeSavingRef.current = false;
        setThemeSaving(false);
        return;
      }
      if (result.ok) {
        themeSavingRef.current = false;
        setThemeSaving(false);
        setThemePreview(null);
        setThemeError(null);
        setThemeRetry(null);
        const confirmed = result.data.theme;
        setState((previous) =>
          previous.kind === "authenticated" && previous.user.id === userId
            ? { kind: "authenticated", user: { ...previous.user, theme: confirmed } }
            : previous,
        );
        return;
      }
      if (result.status === 401 || result.code === "SESSION_REQUIRED") {
        handleSessionExpired();
        return;
      }
      handleThemeError(MESSAGES.themeSaveError, target);
    },
    [handleSessionExpired, handleThemeError],
  );

  const handleThemeToggle = useCallback(() => {
    if (stateRef.current.kind === "authenticated") {
      if (themeSavingRef.current) {
        return;
      }
      const current: Theme = themePreviewRef.current ?? stateRef.current.user.theme ?? systemTheme;
      void saveThemeChoice(current === "light" ? "dark" : "light");
      return;
    }
    setThemeError(null);
    setThemeRetry(null);
    setThemePreview((previous) => {
      const current = previous ?? systemTheme;
      return current === "light" ? "dark" : "light";
    });
  }, [saveThemeChoice, systemTheme]);

  useEffect(() => {
    applyTheme(effectiveTheme);
  }, [effectiveTheme]);

  useEffect(() => subscribeSystemTheme(setSystemTheme), []);

  useEffect(() => {
    mountedRef.current = true;
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
      channelRef.current = channel;
      channel.onmessage = (event: MessageEvent<unknown>) => {
        if (isAuthBroadcast(event.data)) {
          handleBroadcastMessage(event.data);
        }
      };
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== LOGOUT_PENDING_KEY) {
        return;
      }
      const current = stateRef.current;
      if (event.newValue !== null) {
        if (current.kind === "authenticated" || current.kind === "checking") {
          handleRemoteLogout();
        } else if (current.kind === "logged-out" && !current.pendingLogout) {
          setState(loggedOutState({ pendingLogout: true, logoutError: MESSAGES.logoutError }));
        }
        return;
      }
      if (current.kind === "logged-out" && current.pendingLogout) {
        setState(loggedOutState({ notice: MESSAGES.logoutSuccess }));
      }
    };
    window.addEventListener("storage", handleStorage);

    if (isLogoutPending()) {
      setState(loggedOutState({ pendingLogout: true, logoutError: MESSAGES.logoutError }));
    } else {
      void runSessionCheck();
    }

    return () => {
      mountedRef.current = false;
      generationRef.current += 1;
      checkAbortRef.current?.abort();
      logoutAbortRef.current?.abort();
      themeAbortRef.current?.abort();
      window.removeEventListener("storage", handleStorage);
      channel?.close();
      channelRef.current = null;
    };
  }, [handleBroadcastMessage, handleRemoteLogout, runSessionCheck]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void revalidateSession();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleVisibility);
    };
  }, [revalidateSession]);

  const authThemeControl = (
    <ThemeToggle
      theme={effectiveTheme}
      onToggle={handleThemeToggle}
      disabled={themeSaving}
      saving={themeSaving}
      hint="Prévia de tema neste navegador. A preferência é salva na conta após entrar."
    />
  );

  if (state.kind === "checking") {
    return <SessionChecking themeControl={authThemeControl} />;
  }
  if (state.kind === "check-error") {
    return (
      <SessionCheckError themeControl={authThemeControl} onRetry={() => void runSessionCheck()} />
    );
  }
  if (state.kind === "logged-out") {
    return (
      <AuthScreen
        key={state.pendingLogout ? "pending-logout" : "free"}
        notice={state.notice}
        noticeTone={state.noticeTone}
        pendingLogout={state.pendingLogout}
        loggingOut={state.loggingOut}
        logoutError={state.logoutError}
        themeControl={authThemeControl}
        onRetryLogout={handleRetryLogout}
        onAuthenticated={handleAuthenticated}
      />
    );
  }
  return (
    <Board
      key={state.user.id}
      userId={state.user.id}
      refreshToken={refreshToken}
      header={(soundControl, newTaskControl) => (
        <AuthenticatedHeader
          user={state.user}
          onLogout={handleLogout}
          soundControl={soundControl}
          newTaskControl={newTaskControl}
          themeControl={
            <ThemeToggle
              theme={effectiveTheme}
              onToggle={handleThemeToggle}
              disabled={themeSaving}
              saving={themeSaving}
            />
          }
          themeError={themeError}
          themeRetry={
            themeRetry === null ? undefined : (
              <button
                type="button"
                className="retry-button"
                disabled={themeSaving}
                onClick={() => {
                  if (themeRetry !== null) {
                    void saveThemeChoice(themeRetry);
                  }
                }}
              >
                Tentar novamente
              </button>
            )
          }
        />
      )}
      onSessionExpired={handleSessionExpired}
      onLogout={handleLogout}
    />
  );
}

function SessionChecking({ themeControl }: { readonly themeControl?: ReactNode }) {
  return (
    <AuthLayout themeControl={themeControl}>
      <section
        className="auth-card auth-session-card"
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <div className="auth-skeleton" aria-hidden="true">
          <span className="skeleton-bar skeleton-title" />
          <span className="skeleton-bar" />
          <span className="skeleton-bar" />
        </div>
        <h2>{MESSAGES.sessionLoading}</h2>
        <p className="auth-subtitle">{MESSAGES.sessionLoadingText}</p>
        <p className="field-help">{MESSAGES.sessionLoadingNote}</p>
      </section>
    </AuthLayout>
  );
}

function SessionCheckError({
  onRetry,
  themeControl,
}: {
  readonly onRetry: () => void;
  readonly themeControl?: ReactNode;
}) {
  return (
    <AuthLayout themeControl={themeControl}>
      <section className="auth-card" aria-labelledby="session-error-title">
        <h2 id="session-error-title">{MESSAGES.sessionCheckError}</h2>
        <div className="auth-alert" role="alert">
          <p>{MESSAGES.serverError}</p>
          <button type="button" className="primary-button auth-retry-button" onClick={onRetry}>
            Tentar novamente
          </button>
        </div>
      </section>
    </AuthLayout>
  );
}

function initialsFor(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/u)
    .filter((part) => part.length > 0);
  if (parts.length === 0) {
    return "?";
  }
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return `${first}${last}`.toLocaleUpperCase("pt-BR");
}

function AccountMenu({ user }: { readonly user: User }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (rootRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  return (
    <div className="account-menu" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="account-trigger"
        aria-label={`Conta de ${user.name} (${user.email})`}
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={() => setOpen((value) => !value)}
      >
        <span aria-hidden="true">{initialsFor(user.name)}</span>
      </button>
      <div id={popoverId} className="account-popover" hidden={!open}>
        <span className="account-name">{user.name}</span>
        <span className="account-email">{user.email}</span>
      </div>
    </div>
  );
}

function AuthenticatedHeader({
  user,
  onLogout,
  soundControl,
  newTaskControl,
  themeControl,
  themeError,
  themeRetry,
}: {
  readonly user: User;
  readonly onLogout: () => void;
  readonly soundControl?: ReactNode;
  readonly newTaskControl?: ReactNode;
  readonly themeControl?: ReactNode;
  readonly themeError?: string | null;
  readonly themeRetry?: ReactNode;
}) {
  return (
    <>
      <header className="app-header authenticated-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            K
          </span>
          <h1>Kanban Foco</h1>
        </div>
        <div className="account-area">
          {newTaskControl}
          {soundControl}
          {themeControl}
          <AccountMenu user={user} />
          <button type="button" className="logout-button" onClick={onLogout}>
            Sair
          </button>
        </div>
      </header>
      {themeError !== null && themeError !== undefined && (
        <div className="theme-error" role="alert">
          <div className="board-alert board-alert-error">
            <p>{themeError}</p>
            {themeRetry}
          </div>
        </div>
      )}
    </>
  );
}
