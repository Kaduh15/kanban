import type { Theme } from "../api/types";

export function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

const DARK_QUERY = "(prefers-color-scheme: dark)";

export function systemTheme(): Theme {
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(DARK_QUERY).matches
  ) {
    return "dark";
  }
  return "light";
}

export function applyTheme(theme: Theme): void {
  if (typeof document === "undefined") {
    return;
  }
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

export function subscribeSystemTheme(onChange: (theme: Theme) => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const query = window.matchMedia(DARK_QUERY);
  const listener = () => onChange(query.matches ? "dark" : "light");
  listener();
  query.addEventListener?.("change", listener);
  return () => query.removeEventListener?.("change", listener);
}

export const THEME_LABELS: Readonly<Record<Theme, string>> = {
  light: "Claro",
  dark: "Escuro",
};
