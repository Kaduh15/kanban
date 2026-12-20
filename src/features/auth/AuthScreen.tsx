import { type FormEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { login, register } from "../../api/auth";
import type { User } from "../../api/types";
import { AuthLayout } from "./AuthLayout";
import { MESSAGES } from "./messages";
import {
  firstErrorField,
  type LoginErrors,
  type LoginField,
  type RegisterErrors,
  type RegisterField,
  validateLogin,
  validateRegister,
} from "./validation";

const SUCCESS_DELAY_MS = 600;
const LOGIN_FIELD_ORDER: readonly LoginField[] = ["email", "password"];
const REGISTER_FIELD_ORDER: readonly RegisterField[] = ["name", "email", "password"];

type FocusTarget = LoginField | RegisterField | "retry";

interface FocusRequest {
  readonly target: FocusTarget;
  readonly nonce: number;
}

export interface AuthScreenProps {
  readonly notice: string | null;
  readonly noticeTone: "success" | "neutral";
  readonly pendingLogout: boolean;
  readonly loggingOut: boolean;
  readonly logoutError: string | null;
  readonly themeControl?: ReactNode;
  readonly onRetryLogout: () => void;
  readonly onAuthenticated: (user: User) => void;
}

interface FieldProps {
  readonly id: string;
  readonly label: string;
  readonly type: "text" | "email" | "password";
  readonly value: string;
  readonly placeholder: string;
  readonly autoComplete: string;
  readonly error?: string;
  readonly help?: string;
  readonly disabled: boolean;
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly onChange: (value: string) => void;
}

function Field({
  id,
  label,
  type,
  value,
  placeholder,
  autoComplete,
  error,
  help,
  disabled,
  inputRef,
  onChange,
}: FieldProps) {
  const errorId = `${id}-error`;
  const helpId = `${id}-help`;
  const describedBy = [error !== undefined ? errorId : null, help !== undefined ? helpId : null]
    .filter((part) => part !== null)
    .join(" ");

  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <input
        ref={inputRef}
        id={id}
        name={id}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required
        disabled={disabled}
        aria-invalid={error !== undefined}
        aria-describedby={describedBy.length > 0 ? describedBy : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {error !== undefined && (
        <p id={errorId} className="field-error">
          {error}
        </p>
      )}
      {help !== undefined && (
        <p id={helpId} className="field-help">
          {help}
        </p>
      )}
    </div>
  );
}

function SwitchLink({
  href,
  label,
  blocked,
  onActivate,
}: {
  readonly href: string;
  readonly label: string;
  readonly blocked: boolean;
  readonly onActivate: () => void;
}) {
  return (
    <a
      href={href}
      className="auth-link"
      aria-disabled={blocked || undefined}
      tabIndex={blocked ? -1 : undefined}
      onClick={(event) => {
        event.preventDefault();
        if (!blocked) {
          onActivate();
        }
      }}
    >
      {label}
    </a>
  );
}

type LoginBanner =
  { readonly kind: "credentials" } | { readonly kind: "retry"; readonly message: string } | null;

interface LoginFormProps {
  readonly disabled: boolean;
  readonly initialEmail: string;
  readonly onEmailChange: (email: string) => void;
  readonly onSwitchToRegister: () => void;
  readonly onAuthenticated: (user: User) => void;
}

function LoginForm({
  disabled,
  initialEmail,
  onEmailChange,
  onSwitchToRegister,
  onAuthenticated,
}: LoginFormProps) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<LoginErrors>({});
  const [banner, setBanner] = useState<LoginBanner>(null);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const retryRef = useRef<HTMLButtonElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (focusRequest === null) {
      return;
    }
    if (focusRequest.target === "retry") {
      retryRef.current?.focus();
    } else if (focusRequest.target === "email") {
      emailRef.current?.focus();
    } else {
      passwordRef.current?.focus();
    }
  }, [focusRequest]);

  const busy = submitting || success || disabled;

  const requestFocus = (target: FocusTarget) => {
    setFocusRequest((previous) => ({ target, nonce: (previous?.nonce ?? 0) + 1 }));
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);
    onEmailChange(value);
    setBanner(null);
    if (errors.email !== undefined) {
      setErrors((previous) => ({ ...previous, email: undefined }));
    }
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    setBanner(null);
    if (errors.password !== undefined) {
      setErrors((previous) => ({ ...previous, password: undefined }));
    }
  };

  const submit = async () => {
    if (busy) {
      return;
    }
    const trimmedEmail = email.trim();
    const nextErrors = validateLogin({ email: trimmedEmail, password });
    const firstInvalid = firstErrorField(nextErrors, LOGIN_FIELD_ORDER);
    if (firstInvalid !== null) {
      setErrors(nextErrors);
      setBanner(null);
      requestFocus(firstInvalid);
      return;
    }

    setErrors({});
    setSubmitting(true);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const result = await login({ email: trimmedEmail, password }, controller.signal);
    if (!mountedRef.current || controller.signal.aborted) {
      return;
    }
    if (result.ok) {
      setSubmitting(false);
      setSuccess(true);
      setPassword("");
      timerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          onAuthenticated(result.data.user);
        }
      }, SUCCESS_DELAY_MS);
      return;
    }

    setSubmitting(false);
    if (result.code === "INVALID_CREDENTIALS" || result.status === 401) {
      setBanner({ kind: "credentials" });
      setPassword("");
      requestFocus("password");
      return;
    }
    if (result.code === "VALIDATION" && result.field === "email") {
      setErrors({ email: MESSAGES.emailInvalid });
      requestFocus("email");
      return;
    }
    if (result.code === "VALIDATION" && result.field === "password") {
      setErrors({ password: MESSAGES.passwordRequired });
      requestFocus("password");
      return;
    }
    const message =
      result.code === "RATE_LIMITED" || result.status === 429
        ? MESSAGES.rateLimited
        : MESSAGES.serverError;
    setBanner({ kind: "retry", message });
    requestFocus("retry");
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit();
  };

  return (
    <>
      {success && (
        <p className="board-success auth-banner" role="status">
          {MESSAGES.success}
        </p>
      )}
      {banner?.kind === "credentials" && (
        <div className="auth-alert" role="alert">
          <p>{MESSAGES.invalidCredentials}</p>
        </div>
      )}
      {banner?.kind === "retry" && (
        <div className="auth-alert" role="alert">
          <p>{banner.message}</p>
          <button
            ref={retryRef}
            type="button"
            className="primary-button auth-retry-button"
            disabled={busy}
            onClick={() => void submit()}
          >
            Tentar novamente
          </button>
        </div>
      )}
      <form
        className="auth-form"
        noValidate
        onSubmit={handleSubmit}
        aria-busy={submitting || undefined}
      >
        <Field
          id="login-email"
          label="E-mail"
          type="email"
          value={email}
          placeholder="voce@exemplo.com"
          autoComplete="email"
          error={errors.email}
          disabled={busy}
          inputRef={emailRef}
          onChange={handleEmailChange}
        />
        <Field
          id="login-password"
          label="Senha"
          type="password"
          value={password}
          placeholder="Sua senha"
          autoComplete="current-password"
          error={errors.password}
          disabled={busy}
          inputRef={passwordRef}
          onChange={handlePasswordChange}
        />
        <button type="submit" className="primary-button auth-submit" disabled={busy}>
          Entrar
        </button>
      </form>
      <p className="auth-switch">
        Ainda não tem conta?{" "}
        <SwitchLink
          href="#criar-conta"
          label="Criar conta"
          blocked={busy}
          onActivate={onSwitchToRegister}
        />
      </p>
    </>
  );
}

type RegisterBanner =
  { readonly kind: "email-in-use" } | { readonly kind: "retry"; readonly message: string } | null;

interface RegisterFormProps {
  readonly disabled: boolean;
  readonly initialEmail: string;
  readonly onEmailChange: (email: string) => void;
  readonly onSwitchToLogin: () => void;
  readonly onGoToLogin: (email: string) => void;
  readonly onAuthenticated: (user: User) => void;
}

function RegisterForm({
  disabled,
  initialEmail,
  onEmailChange,
  onSwitchToLogin,
  onGoToLogin,
  onAuthenticated,
}: RegisterFormProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [banner, setBanner] = useState<RegisterBanner>(null);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const retryRef = useRef<HTMLButtonElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (focusRequest === null) {
      return;
    }
    if (focusRequest.target === "retry") {
      retryRef.current?.focus();
    } else if (focusRequest.target === "name") {
      nameRef.current?.focus();
    } else if (focusRequest.target === "email") {
      emailRef.current?.focus();
    } else {
      passwordRef.current?.focus();
    }
  }, [focusRequest]);

  const busy = submitting || success || disabled;

  const requestFocus = (target: FocusTarget) => {
    setFocusRequest((previous) => ({ target, nonce: (previous?.nonce ?? 0) + 1 }));
  };

  const clearFieldError = (field: RegisterField) => {
    setErrors((previous) => {
      if (previous[field] === undefined) {
        return previous;
      }
      return { ...previous, [field]: undefined };
    });
  };

  const submit = async () => {
    if (busy) {
      return;
    }
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const nextErrors = validateRegister({ name: trimmedName, email: trimmedEmail, password });
    const firstInvalid = firstErrorField(nextErrors, REGISTER_FIELD_ORDER);
    if (firstInvalid !== null) {
      setErrors(nextErrors);
      setBanner(null);
      requestFocus(firstInvalid);
      return;
    }

    setErrors({});
    setSubmitting(true);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const result = await register(
      { name: trimmedName, email: trimmedEmail, password },
      controller.signal,
    );
    if (!mountedRef.current || controller.signal.aborted) {
      return;
    }
    if (result.ok) {
      setSubmitting(false);
      setSuccess(true);
      setPassword("");
      timerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          onAuthenticated(result.data.user);
        }
      }, SUCCESS_DELAY_MS);
      return;
    }

    setSubmitting(false);
    if (result.code === "EMAIL_IN_USE" || result.status === 409) {
      setBanner({ kind: "email-in-use" });
      setPassword("");
      requestFocus("email");
      return;
    }
    if (result.code === "VALIDATION" && result.field === "name") {
      setErrors({ name: MESSAGES.nameRequired });
      requestFocus("name");
      return;
    }
    if (result.code === "VALIDATION" && result.field === "email") {
      setErrors({ email: MESSAGES.emailInvalid });
      requestFocus("email");
      return;
    }
    if (result.code === "VALIDATION" && result.field === "password") {
      setErrors({ password: MESSAGES.passwordLength });
      requestFocus("password");
      return;
    }
    const message =
      result.code === "RATE_LIMITED" || result.status === 429
        ? MESSAGES.rateLimited
        : MESSAGES.serverError;
    setBanner({ kind: "retry", message });
    requestFocus("retry");
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit();
  };

  return (
    <>
      {success && (
        <p className="board-success auth-banner" role="status">
          {MESSAGES.success}
        </p>
      )}
      {banner?.kind === "email-in-use" && (
        <div className="auth-alert" role="alert">
          <p>{MESSAGES.emailInUse}</p>
          <button
            type="button"
            className="primary-button auth-retry-button"
            disabled={busy}
            onClick={() => onGoToLogin(email.trim())}
          >
            Ir para Entrar
          </button>
        </div>
      )}
      {banner?.kind === "retry" && (
        <div className="auth-alert" role="alert">
          <p>{banner.message}</p>
          <button
            ref={retryRef}
            type="button"
            className="primary-button auth-retry-button"
            disabled={busy}
            onClick={() => void submit()}
          >
            Tentar novamente
          </button>
        </div>
      )}
      <form
        className="auth-form"
        noValidate
        onSubmit={handleSubmit}
        aria-busy={submitting || undefined}
      >
        <Field
          id="register-name"
          label="Nome"
          type="text"
          value={name}
          placeholder="Como você quer ser chamado"
          autoComplete="name"
          error={errors.name}
          disabled={busy}
          inputRef={nameRef}
          onChange={(value) => {
            setName(value);
            setBanner(null);
            clearFieldError("name");
          }}
        />
        <Field
          id="register-email"
          label="E-mail"
          type="email"
          value={email}
          placeholder="voce@exemplo.com"
          autoComplete="email"
          error={errors.email}
          disabled={busy}
          inputRef={emailRef}
          onChange={(value) => {
            setEmail(value);
            onEmailChange(value);
            setBanner(null);
            clearFieldError("email");
          }}
        />
        <Field
          id="register-password"
          label="Senha"
          type="password"
          value={password}
          placeholder="Crie uma senha"
          autoComplete="new-password"
          error={errors.password}
          help="Use de 15 a 128 caracteres."
          disabled={busy}
          inputRef={passwordRef}
          onChange={(value) => {
            setPassword(value);
            setBanner(null);
            clearFieldError("password");
          }}
        />
        <button type="submit" className="primary-button auth-submit" disabled={busy}>
          Criar conta
        </button>
      </form>
      <p className="auth-switch">
        Já tem conta?{" "}
        <SwitchLink href="#entrar" label="Entrar" blocked={busy} onActivate={onSwitchToLogin} />
      </p>
    </>
  );
}

export function AuthScreen({
  notice,
  noticeTone,
  pendingLogout,
  loggingOut,
  logoutError,
  themeControl,
  onRetryLogout,
  onAuthenticated,
}: AuthScreenProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const blocked = pendingLogout || loggingOut || logoutError !== null;

  return (
    <AuthLayout
      footer={mode === "login" ? MESSAGES.loginFooter : MESSAGES.registerFooter}
      themeControl={themeControl}
      variant={mode}
    >
      {notice !== null && (
        <p
          className={`board-success auth-notice${noticeTone === "neutral" ? " auth-notice-neutral" : ""}`}
          role="status"
        >
          {notice}
        </p>
      )}
      <section
        className="auth-card"
        aria-labelledby="auth-title"
        aria-busy={loggingOut || undefined}
      >
        <h2 id="auth-title">{mode === "login" ? "Entrar" : "Criar conta"}</h2>
        <p className="auth-subtitle">
          {mode === "login"
            ? "Use seu e-mail e senha para acessar seu quadro."
            : "Leva menos de um minuto para começar."}
        </p>
        {loggingOut && (
          <p className="auth-info" role="status">
            {MESSAGES.loggingOut}
          </p>
        )}
        {logoutError !== null && (
          <div className="auth-alert" role="alert">
            <p>{logoutError}</p>
            <button
              type="button"
              className="primary-button auth-retry-button"
              disabled={loggingOut}
              onClick={onRetryLogout}
            >
              Tentar novamente
            </button>
          </div>
        )}
        {mode === "login" ? (
          <LoginForm
            key="login"
            disabled={blocked}
            initialEmail={email}
            onEmailChange={setEmail}
            onSwitchToRegister={() => setMode("register")}
            onAuthenticated={onAuthenticated}
          />
        ) : (
          <RegisterForm
            key="register"
            disabled={blocked}
            initialEmail={email}
            onEmailChange={setEmail}
            onSwitchToLogin={() => setMode("login")}
            onGoToLogin={(value) => {
              setEmail(value);
              setMode("login");
            }}
            onAuthenticated={onAuthenticated}
          />
        )}
      </section>
    </AuthLayout>
  );
}
