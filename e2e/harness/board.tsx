import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Board } from "../../src/features/board/Board";
import "../../src/styles.css";

const container = document.getElementById("root");
if (!container) {
  throw new Error("Elemento #root não encontrado.");
}

createRoot(container).render(
  <StrictMode>
    <Board />
  </StrictMode>,
);
