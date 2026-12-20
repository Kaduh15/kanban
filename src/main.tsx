import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./features/auth/App";
import { applyTheme, systemTheme } from "./theme/theme";
import "./tokens.css";
import "./styles.css";

applyTheme(systemTheme());

const container = document.getElementById("root");
if (!container) {
  throw new Error("Elemento #root não encontrado.");
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
