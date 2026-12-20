import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { getSession, logout } from "../../api/auth";
import type { User } from "../../api/types";
import { Board } from "../board/Board";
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
      setState(loggedOutState());
      return;
    }
    setState({ kind: "check-error" });
  }, []);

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
    [broadcast],
  );

  const handleLogout = useCallback(() => {
    if (stateRef.current.kind !== "authenticated") {
      return;
    }
    const generation = ++generationRef.current;
    checkAbortRef.current?.abort();
    markLogoutPending();
    broadcast({ type: "logout" });
    setState(loggedOutState({ pendingLogout: true, loggingOut: true }));
    void performLogout(generation);
  }, [broadcast, performLogout]);

  const handleRetryLogout = useCallback(() => {
    const current = stateRef.current;
    if (current.kind !== "logged-out" || current.loggingOut) {
      return;
    }
    const generation = ++generationRef.current;
    checkAbortRef.current?.abort();
    markLogoutPending();
    broadcast({ type: "logout" });
    setState(loggedOutState({ pendingLogout: true, loggingOut: true }));
    void performLogout(generation);
  }, [broadcast, performLogout]);

  const handleAuthenticated = useCallback(
    (user: User) => {
      const current = stateRef.current;
      if (isLogoutPending() || (current.kind === "logged-out" && current.pendingLogout)) {
        setState(loggedOutState({ pendingLogout: true, logoutError: MESSAGES.logoutError }));
        return;
      }
      generationRef.current += 1;
      setState({ kind: "authenticated", user });
      setRefreshToken((value) => value + 1);
      broadcast({ type: "session-changed" });
    },
    [broadcast],
  );

  const handleRemoteLogout = useCallback(() => {
    generationRef.current += 1;
    checkAbortRef.current?.abort();
    logoutAbortRef.current?.abort();
    markLogoutPending();
    setState(loggedOutState({ pendingLogout: true, loggingOut: true }));
  }, []);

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
        setState(loggedOutState({ pendingLogout: true, logoutError: MESSAGES.logoutError }));
        return;
      }
      void runSessionCheck();
    },
    [handleRemoteLogout, runSessionCheck],
  );

  const revalidateSession = useCallback(async () => {
    if (stateRef.current.kind !== "authenticated" || revalidatingRef.current) {
      return;
    }
    if (isLogoutPending()) {
      generationRef.current += 1;
      checkAbortRef.current?.abort();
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
      if (
        next.id !== latest.user.id ||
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
      setState(loggedOutState({ notice: MESSAGES.sessionExpired, noticeTone: "neutral" }));
    }
  }, []);

  const handleSessionExpired = useCallback(() => {
    generationRef.current += 1;
    checkAbortRef.current?.abort();
    logoutAbortRef.current?.abort();
    setState(loggedOutState({ notice: MESSAGES.sessionExpired, noticeTone: "neutral" }));
  }, []);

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

  if (state.kind === "checking") {
    return <SessionChecking />;
  }
  if (state.kind === "check-error") {
    return <SessionCheckError onRetry={() => void runSessionCheck()} />;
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
      header={(soundControl) => (
        <AuthenticatedHeader
          user={state.user}
          onLogout={handleLogout}
          soundControl={soundControl}
        />
      )}
      onSessionExpired={handleSessionExpired}
      onLogout={handleLogout}
    />
  );
}

function SessionChecking() {
  return (
    <AuthLayout>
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

function SessionCheckError({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <AuthLayout>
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

function AuthenticatedHeader({
  user,
  onLogout,
  soundControl,
}: {
  readonly user: User;
  readonly onLogout: () => void;
  readonly soundControl?: ReactNode;
}) {
  return (
    <header className="app-header authenticated-header">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          K
        </span>
        <div>
          <h1>Kanban Foco Diário</h1>
          <p className="brand-subtitle">Seu quadro pessoal · sincronizado em qualquer aparelho</p>
        </div>
      </div>
      <div className="account-area">
        {soundControl}
        <span className="session-dot" aria-hidden="true" />
        <div className="account-identity">
          <span className="account-name">{user.name}</span>
          <span className="account-email">{user.email}</span>
        </div>
        <button type="button" className="logout-button" onClick={onLogout}>
          Sair
        </button>
      </div>
    </header>
  );
}
