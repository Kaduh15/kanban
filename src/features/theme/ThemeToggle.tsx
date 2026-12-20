import type { Theme } from "../../api/types";
import { THEME_LABELS } from "../../theme/theme";

interface ThemeToggleProps {
  readonly theme: Theme;
  readonly onToggle: () => void;
  readonly disabled?: boolean;
  readonly saving?: boolean;
  readonly hint?: string;
}

export function ThemeToggle({
  theme,
  onToggle,
  disabled = false,
  saving = false,
  hint,
}: ThemeToggleProps) {
  const next: Theme = theme === "light" ? "dark" : "light";
  const label = THEME_LABELS[theme];
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={`Tema: ${label}. Alternar para ${THEME_LABELS[next]}`}
      aria-pressed={theme === "dark"}
      aria-busy={saving || undefined}
      title={hint}
      disabled={disabled}
      onClick={onToggle}
    >
      {theme === "light" ? <SunIcon /> : <MoonIcon />}
      <span>{label}</span>
    </button>
  );
}

function SunIcon() {
  return (
    <svg
      className="theme-toggle-icon"
      viewBox="0 0 16 16"
      width="15"
      height="15"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="3" />
      <path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      className="theme-toggle-icon"
      viewBox="0 0 16 16"
      width="15"
      height="15"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M13.2 9.8A5.4 5.4 0 0 1 6.2 2.8a5.4 5.4 0 1 0 7 7Z" />
    </svg>
  );
}
