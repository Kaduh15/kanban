import type { ReactNode } from "react";

interface AuthLayoutProps {
  readonly children: ReactNode;
  readonly footer?: string;
  readonly themeControl?: ReactNode;
  readonly variant?: "login" | "register";
}

export function AuthLayout({ children, footer, themeControl, variant = "login" }: AuthLayoutProps) {
  return (
    <div className="auth-page">
      <aside className="auth-hero">
        <div className="auth-brand">
          <span className="brand-mark" aria-hidden="true">
            K
          </span>
          <h1>Kanban Foco Diário</h1>
        </div>
        <p className="auth-mobile-tagline">No máximo 3 tarefas em Hoje.</p>
        <div className="auth-promo">
          {variant === "login" ? (
            <>
              <p className="auth-promo-title">Foco diário. Sem ruído.</p>
              <p className="auth-promo-text">
                Organize no máximo 3 tarefas em Hoje e execute com Pomodoro integrado.
              </p>
            </>
          ) : (
            <>
              <p className="auth-promo-title">Comece com 3 prioridades.</p>
              <p className="auth-promo-text">
                Um quadro calmo para terminar o que importa todos os dias.
              </p>
            </>
          )}
          <div className="auth-preview" aria-hidden="true">
            <div className="auth-preview-head">
              <span>HOJE</span>
              <span className="auth-preview-count">2/3</span>
            </div>
            <div className="auth-preview-card">
              <span className="auth-preview-dot auth-preview-dot-accent" />
              <div>
                <p className="auth-preview-title">Revisar proposta</p>
                <p className="auth-preview-meta">18:42 · Em foco</p>
              </div>
            </div>
            <div className="auth-preview-card">
              <span className="auth-preview-dot auth-preview-dot-warning" />
              <div>
                <p className="auth-preview-title">Enviar relatório semanal</p>
                <p className="auth-preview-meta">25:00 · 1 ciclo</p>
              </div>
            </div>
          </div>
        </div>
      </aside>
      <div className="auth-panel">
        {themeControl !== undefined && <div className="auth-panel-top">{themeControl}</div>}
        {children}
        {footer !== undefined && <p className="auth-footer-note">{footer}</p>}
      </div>
    </div>
  );
}
