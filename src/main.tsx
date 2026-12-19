import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

function App() {
  return (
    <main>
      <h1>Kanban Foco Diário</h1>
      <p>Salvo automaticamente neste navegador · sem login</p>
    </main>
  );
}

const container = document.getElementById("root");
if (!container) {
  throw new Error("Elemento #root não encontrado.");
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
