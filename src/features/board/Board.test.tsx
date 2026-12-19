import { act } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { Board } from "./Board";
import { STORAGE_KEY } from "./storage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  if (root !== null) {
    act(() => {
      root?.unmount();
    });
  }
  container?.remove();
  root = null;
  container = null;
  window.localStorage.clear();
});

describe("Board", () => {
  it("mostra loading antes de hidratar e depois assume o estado vazio com as quatro colunas", async () => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);

    flushSync(() => {
      root?.render(<Board />);
    });

    const loading = container.querySelector(".board-loading");
    expect(loading).not.toBeNull();
    expect(loading?.textContent).toContain(
      "Ao abrir o app, os dados locais são lidos antes de mostrar o quadro.",
    );
    expect(container.querySelectorAll(".skeleton-column")).toHaveLength(4);
    expect(container.textContent).not.toContain("Seu quadro está vazio.");

    await act(async () => {
      await Promise.resolve();
    });

    expect(container.querySelector(".board-loading")).toBeNull();
    expect(container.textContent).toContain(
      "Seu quadro está vazio. Escreva o título de uma tarefa acima e clique em Criar tarefa para começar.",
    );
    expect(container.querySelectorAll(".board-column")).toHaveLength(4);
    expect(container.querySelectorAll(".column-count")).toHaveLength(4);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("diferencia a mensagem de erro de leitura da mensagem de erro de escrita", () => {
    const getItemSpy = window.localStorage.getItem.bind(window.localStorage);
    window.localStorage.getItem = () => {
      throw new DOMException("Acesso bloqueado", "SecurityError");
    };

    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    act(() => {
      root?.render(<Board />);
    });

    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Não foi possível ler as tarefas salvas neste navegador.");
    expect(alert?.textContent).not.toContain(
      "Não foi possível salvar as alterações neste navegador.",
    );
    expect(alert?.querySelector("button")?.textContent).toBe("Tentar novamente");
    expect(container.querySelectorAll(".board-column")).toHaveLength(4);

    window.localStorage.getItem = getItemSpy;
  });
});
