import type { ReactNode } from "react";

interface AuthLayoutProps {
  readonly children: ReactNode;
  readonly footer?: string;
}

export function AuthLayout({ children, footer }: AuthLayoutProps) {
  return (
    <div className="auth-page">
      <header className="auth-brand">
        <span className="brand-mark" aria-hidden="true">
          K
        </span>
        <h1>Kanban Foco Diário</h1>
        <p>Seu quadro pessoal, salvo com segurança e acessível em qualquer aparelho.</p>
      </header>
      {children}
      {footer !== undefined && <p className="auth-footer-note">{footer}</p>}
    </div>
  );
}
