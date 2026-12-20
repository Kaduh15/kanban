import { act } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Board } from "./Board";
import type { Task } from "./model";
import { STORAGE_KEY } from "./storage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const task: Task = { id: "t1", title: "Revisar orçamento", column: "backlog" };
const SAVE_ERROR =
  "Não foi possível salvar sua alteração no servidor. O quadro voltou ao último estado salvo. Tente novamente.";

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
  vi.restoreAllMocks();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => {
    resolve = next;
  });
  return { promise, resolve };
}

type Route = (url: string, init?: RequestInit) => Response | Promise<Response>;

function mockFetch(route: Route) {
  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    return Promise.resolve(route(url, init));
  });
}

async function flush(times = 5) {
  for (let index = 0; index < times; index += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

async function renderBoard(props: Parameters<typeof Board>[0] = {}) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(<Board {...props} />);
  });
}

async function rerenderBoard(props: Parameters<typeof Board>[0] = {}) {
  await act(async () => {
    root?.render(<Board {...props} />);
  });
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function setSelectValue(select: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
  setter?.call(select, value);
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

function setTextareaValue(textarea: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  setter?.call(textarea, value);
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
}

const MENU_LABELS = new Set([
  "Editar",
  "Excluir",
  "Zerar",
  "Iniciar pausa curta",
  "Iniciar novo foco",
  "Iniciar foco",
]);

function findButtonByText(scope: ParentNode, text: string): HTMLButtonElement | undefined {
  return [...scope.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === text,
  );
}

function buttonByText(scope: ParentNode, text: string): HTMLButtonElement | undefined {
  if (text === "Mover para") {
    const trigger = scope.querySelector<HTMLButtonElement>('button[aria-label="Mover para"]');
    if (trigger) {
      return trigger;
    }
  }
  const direct = findButtonByText(scope, text);
  if (direct) {
    return direct;
  }
  const root = scope as ParentNode;
  if (MENU_LABELS.has(text)) {
    const more = root.querySelector<HTMLButtonElement>(".card-more");
    if (more) {
      flushSync(() => {
        more.click();
      });
      return findButtonByText(scope, text);
    }
  }
  const createDialogTexts = new Set([
    "Criar tarefa",
    "+ Mais detalhes",
    "− Menos detalhes",
    "Sem prioridade",
    "Baixa",
    "Média",
    "Alta",
  ]);
  if (createDialogTexts.has(text) && !root.querySelector("#task-title")) {
    const opener = root.querySelector<HTMLButtonElement>(".new-task-button");
    if (opener) {
      flushSync(() => {
        opener.click();
      });
      return findButtonByText(scope, text);
    }
  }
  if (text === "Criar tarefa") {
    const opener = root.querySelector<HTMLButtonElement>(".new-task-button");
    if (opener) {
      flushSync(() => {
        opener.click();
      });
      return findButtonByText(scope, text);
    }
  }
  return undefined;
}

function menuItemByText(scope: ParentNode, text: string): HTMLButtonElement | undefined {
  return [...scope.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find((item) =>
    item.textContent?.includes(text),
  );
}

function createInput(): HTMLInputElement {
  let input = container?.querySelector<HTMLInputElement>("#task-title");
  if (!input) {
    const opener = container?.querySelector<HTMLButtonElement>(".new-task-button");
    if (opener) {
      flushSync(() => {
        opener.click();
      });
    }
    input = container?.querySelector<HTMLInputElement>("#task-title");
  }
  if (!input) {
    throw new Error("Campo de título ausente.");
  }
  return input;
}

function trackedBoardStorage() {
  const storage = window.localStorage;
  const originalGet = storage.getItem.bind(storage);
  const originalSet = storage.setItem.bind(storage);
  const originalRemove = storage.removeItem.bind(storage);
  const reads: string[] = [];
  const writes: string[] = [];
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(function getItem(key: string) {
    if (key === STORAGE_KEY) reads.push(key);
    return originalGet(key);
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function setItem(
    key: string,
    value: string,
  ) {
    if (key === STORAGE_KEY) writes.push(value);
    return originalSet(key, value);
  });
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(function removeItem(key: string) {
    if (key === STORAGE_KEY) writes.push("");
    return originalRemove(key);
  });
  return { reads, writes };
}

describe("Board conectado à API", () => {
  it("mostra loading e depois o quadro vazio da conta com as quatro colunas", async () => {
    const { reads, writes } = trackedBoardStorage();
    const pending = deferred<Response>();
    const fetchSpy = mockFetch((url) => {
      if (url === "/api/tasks") return pending.promise;
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();

    expect(container?.querySelector(".board-loading")?.textContent).toContain(
      "Nenhuma tarefa aparece até a leitura terminar; a sessão não é perdida.",
    );
    expect(container?.querySelectorAll(".skeleton-column")).toHaveLength(4);
    expect(container?.textContent).not.toContain("Seu quadro está vazio.");

    await act(async () => {
      pending.resolve(jsonResponse({ tasks: [] }));
    });
    await flush();

    expect(container?.querySelector(".board-loading")).toBeNull();
    expect(container?.querySelector('[data-board-phase="ready"]')).not.toBeNull();
    expect(container?.textContent).toContain(
      "Seu quadro está vazio. Crie sua primeira tarefa acima para começar.",
    );
    expect(container?.querySelectorAll(".board-column")).toHaveLength(4);
    expect(container?.querySelectorAll(".column-count")).toHaveLength(4);
    expect(container?.querySelector(".board-footer")?.textContent).toContain(
      "Sincronizado com sua conta",
    );
    expect(fetchSpy.mock.calls[0]?.[0]).toBe("/api/tasks");
    expect(fetchSpy.mock.calls[0]?.[1]).toMatchObject({
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
    expect(reads).toEqual([]);
    expect(writes).toEqual([]);
  });

  it("mostra erro ao carregar, permite tentar novamente e sair", async () => {
    let calls = 0;
    const onLogout = vi.fn();
    mockFetch((url) => {
      if (url === "/api/tasks") {
        calls += 1;
        return calls === 1
          ? jsonResponse({ error: { code: "UNAVAILABLE", message: "Indisponível." } }, 503)
          : jsonResponse({ tasks: [] });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard({ onLogout });
    await flush();

    const alert = container?.querySelector<HTMLElement>("[role='alert']");
    expect(alert?.textContent).toContain(
      "Não foi possível carregar seu quadro. Verifique sua conexão e tente novamente.",
    );
    expect(buttonByText(alert as HTMLElement, "Tentar novamente")).toBeDefined();
    expect(buttonByText(alert as HTMLElement, "Sair")).toBeDefined();
    expect(container?.querySelector(".board-column")).toBeNull();

    await act(async () => {
      buttonByText(alert as HTMLElement, "Sair")?.click();
    });
    expect(onLogout).toHaveBeenCalledTimes(1);

    await act(async () => {
      buttonByText(container as HTMLElement, "Tentar novamente")?.click();
    });
    await flush();

    expect(calls).toBe(2);
    expect(container?.querySelector('[data-board-phase="ready"]')).not.toBeNull();
    expect(container?.querySelectorAll(".board-column")).toHaveLength(4);
  });

  it("cria tarefa na API, bloqueia envio duplicado, relê o quadro e anuncia só após confirmação", async () => {
    const createGate = deferred<Response>();
    let listCalls = 0;
    let tasks: Task[] = [];
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        listCalls += 1;
        return jsonResponse({ tasks });
      }
      if (url === "/api/tasks" && init?.method === "POST") {
        return createGate.promise.then((response) => {
          if (response.ok) {
            tasks = [task];
          }
          return response;
        });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();
    expect(listCalls).toBe(1);

    await act(async () => {
      setInputValue(createInput(), "  Revisar orçamento  ");
    });
    await act(async () => {
      buttonByText(container as HTMLElement, "Criar tarefa")?.click();
    });

    const submit = buttonByText(container as HTMLElement, "Criar tarefa");
    expect(submit?.disabled).toBe(true);
    expect(createInput().disabled).toBe(true);
    expect(container?.textContent).not.toContain("Tarefa criada e sincronizada com sua conta.");
    const postCalls = fetchSpy.mock.calls.filter(([, init]) => init?.method === "POST");
    expect(postCalls).toHaveLength(1);
    const firstBody = JSON.parse(String(postCalls[0]?.[1]?.body)) as {
      operationId: string;
      title: string;
    };
    expect(firstBody).toMatchObject({ title: "Revisar orçamento" });
    expect(firstBody.operationId).toMatch(/^[\da-f-]{36}$/);

    await act(async () => {
      createGate.resolve(jsonResponse({ task }, 201));
    });
    await flush();

    expect(container?.querySelector(".create-task-dialog")).toBeNull();
    expect(container?.querySelector("#task-title")).toBeNull();
    expect(container?.querySelector('[data-column="backlog"] .task-title')?.textContent).toBe(
      "Revisar orçamento",
    );
    expect(container?.querySelector(".board-success")?.textContent).toBe(
      "Tarefa criada e sincronizada com sua conta.",
    );
    expect(listCalls).toBeGreaterThanOrEqual(2);
    expect(container?.querySelector('[data-task-id="t1"]')).not.toBeNull();
  });

  it("em falha ao criar mantém o título, mostra erro e repete com o mesmo operationId sem duplicar", async () => {
    let tasks: Task[] = [];
    let postCalls = 0;
    let failFirst = true;
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        return jsonResponse({ tasks });
      }
      if (url === "/api/tasks" && init?.method === "POST") {
        postCalls += 1;
        if (failFirst) {
          failFirst = false;
          return jsonResponse({ error: { code: "UNAVAILABLE", message: "Indisponível." } }, 503);
        }
        tasks = [task];
        return jsonResponse({ task }, 201);
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();
    await act(async () => {
      setInputValue(createInput(), "Revisar orçamento");
    });
    await act(async () => {
      buttonByText(container as HTMLElement, "Criar tarefa")?.click();
    });
    await flush();

    const alert = container?.querySelector<HTMLElement>("[role='alert']");
    expect(alert?.textContent).toContain(SAVE_ERROR);
    expect(createInput().value).toBe("Revisar orçamento");
    expect(container?.querySelector(".task-card")).toBeNull();
    expect(container?.textContent).not.toContain("Tarefa criada e sincronizada com sua conta.");

    const firstBodies = fetchSpy.mock.calls
      .filter(([, init]) => init?.method === "POST")
      .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);
    expect(firstBodies).toHaveLength(1);

    await act(async () => {
      buttonByText(alert as HTMLElement, "Tentar novamente")?.click();
    });
    await flush();

    expect(postCalls).toBe(2);
    const bodies = fetchSpy.mock.calls
      .filter(([, init]) => init?.method === "POST")
      .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);
    expect(bodies[1]).toEqual(bodies[0]);
    expect(container?.querySelectorAll(".task-card")).toHaveLength(1);
    expect(container?.querySelector(".board-alert")).toBeNull();
    expect(container?.querySelector(".board-success")?.textContent).toBe(
      "Tarefa criada e sincronizada com sua conta.",
    );
  });

  it("move por menu acessível via PATCH, atualiza o card, foca o destino e relê o quadro", async () => {
    let tasks: Task[] = [task];
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        return jsonResponse({ tasks });
      }
      if (url === "/api/tasks/t1" && init?.method === "PATCH") {
        const moved = { ...task, column: "today" } as const;
        tasks = [moved];
        return jsonResponse({ task: moved });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();

    const card = container?.querySelector<HTMLElement>('[data-task-id="t1"]');
    await act(async () => {
      buttonByText(card as HTMLElement, "Mover para")?.click();
    });
    const menu = card?.querySelector('[role="menu"]');
    expect(menu?.textContent).toContain("Hoje");
    await act(async () => {
      buttonByText(menu as HTMLElement, "Hoje")?.click();
    });
    await flush();

    const patchCalls = fetchSpy.mock.calls.filter(([, init]) => init?.method === "PATCH");
    expect(patchCalls).toHaveLength(1);
    expect(patchCalls[0]?.[0]).toBe("/api/tasks/t1");
    const body = JSON.parse(String(patchCalls[0]?.[1]?.body)) as {
      operationId: string;
      column: string;
    };
    expect(body.column).toBe("today");
    expect(body.operationId).toMatch(/^[\da-f-]{36}$/);
    expect(container?.querySelector('[data-column="today"] .task-title')?.textContent).toBe(
      "Revisar orçamento",
    );
    expect(container?.querySelector('[data-column="today"] .task-card')).toBe(
      document.activeElement,
    );
    expect(container?.querySelector(".board-success")?.textContent).toBe(
      "Tarefa movida para Hoje e sincronizada com sua conta.",
    );
    const getCalls = fetchSpy.mock.calls.filter(
      ([url, init]) => url === "/api/tasks" && (init?.method ?? "GET") === "GET",
    );
    expect(getCalls.length).toBeGreaterThanOrEqual(2);
  });

  it("em falha ao mover mantém o card na origem e repete com o mesmo operationId", async () => {
    let tasks: Task[] = [task];
    let failFirst = true;
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        return jsonResponse({ tasks });
      }
      if (url === "/api/tasks/t1" && init?.method === "PATCH") {
        if (failFirst) {
          failFirst = false;
          return jsonResponse({ error: { code: "UNAVAILABLE", message: "Indisponível." } }, 503);
        }
        const moved = { ...task, column: "doing" } as const;
        tasks = [moved];
        return jsonResponse({ task: moved });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();
    const card = container?.querySelector<HTMLElement>('[data-task-id="t1"]');
    await act(async () => {
      buttonByText(card as HTMLElement, "Mover para")?.click();
    });
    await act(async () => {
      buttonByText(card?.querySelector('[role="menu"]') as HTMLElement, "Em andamento")?.click();
    });
    await flush();

    const alert = container?.querySelector<HTMLElement>("[role='alert']");
    expect(alert?.textContent).toContain(SAVE_ERROR);
    expect(container?.querySelector('[data-column="backlog"] .task-card')).not.toBeNull();
    expect(container?.querySelector('[data-column="doing"] .task-card')).toBeNull();
    expect(container?.textContent).not.toContain("Tarefa movida");

    await act(async () => {
      buttonByText(alert as HTMLElement, "Tentar novamente")?.click();
    });
    await flush();

    const bodies = fetchSpy.mock.calls
      .filter(([, init]) => init?.method === "PATCH")
      .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toEqual(bodies[0]);
    expect(container?.querySelector('[data-column="doing"] .task-card')).not.toBeNull();
    expect(container?.querySelectorAll('[data-task-id="t1"]')).toHaveLength(1);
    expect(container?.querySelector(".board-alert")).toBeNull();
  });

  it("em 401 ao carregar ou salvar avisa a sessão sem gravar quadro local", async () => {
    const { reads, writes } = trackedBoardStorage();
    const onSessionExpired = vi.fn();
    let mode: "load" | "save" = "load";
    mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        if (mode === "load") {
          return jsonResponse({ error: { code: "SESSION_REQUIRED", message: "Entre." } }, 401);
        }
        return jsonResponse({ tasks: [] });
      }
      if (url === "/api/tasks" && init?.method === "POST") {
        return jsonResponse({ error: { code: "SESSION_REQUIRED", message: "Entre." } }, 401);
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard({ onSessionExpired });
    await flush();
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(container?.querySelector("[role='alert']")).toBeNull();

    mode = "save";
    onSessionExpired.mockClear();
    await renderBoard({ onSessionExpired });
    await flush();
    await act(async () => {
      setInputValue(createInput(), "Tarefa");
    });
    await act(async () => {
      buttonByText(container as HTMLElement, "Criar tarefa")?.click();
    });
    await flush();

    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(container?.querySelector(".board-alert")).toBeNull();
    expect(reads).toEqual([]);
    expect(writes).toEqual([]);
  });

  it("retorno à aba com erro de gravação preserva banner, rascunho e operationId", async () => {
    let listCalls = 0;
    let postCalls = 0;
    let tasks: Task[] = [];
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        listCalls += 1;
        return jsonResponse({ tasks });
      }
      if (url === "/api/tasks" && init?.method === "POST") {
        postCalls += 1;
        if (postCalls === 1) {
          return jsonResponse({ error: { code: "UNAVAILABLE", message: "Indisponível." } }, 503);
        }
        tasks = [task];
        return jsonResponse({ task }, 201);
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();
    await act(async () => {
      setInputValue(createInput(), "Revisar orçamento");
    });
    await act(async () => {
      buttonByText(container as HTMLElement, "Criar tarefa")?.click();
    });
    await flush();

    expect(container?.querySelector("[role='alert']")?.textContent).toContain(SAVE_ERROR);
    expect(createInput().value).toBe("Revisar orçamento");

    await rerenderBoard({ refreshToken: 1 });
    await flush();

    expect(listCalls).toBeGreaterThanOrEqual(2);
    expect(container?.querySelector(".board-loading")).toBeNull();
    expect(container?.querySelector(".board-alert")?.textContent).toContain(SAVE_ERROR);
    expect(createInput().value).toBe("Revisar orçamento");
    expect(container?.querySelector(".task-card")).toBeNull();

    await act(async () => {
      buttonByText(container as HTMLElement, "Tentar novamente")?.click();
    });
    await flush();

    const bodies = fetchSpy.mock.calls
      .filter(([, init]) => init?.method === "POST")
      .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toEqual(bodies[0]);
    expect(container?.querySelector(".board-alert")).toBeNull();
    expect(container?.querySelectorAll(".task-card")).toHaveLength(1);
  });

  it("retorno à aba atualiza em silêncio sem esqueleto, sem perder foco ou rascunho no diálogo aberto", async () => {
    const remote: Task = { id: "t2", title: "Tarefa de outro aparelho", column: "today" };
    const refreshGate = deferred<Response>();
    let listCalls = 0;
    mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        listCalls += 1;
        return listCalls === 1
          ? jsonResponse({ tasks: [task] })
          : refreshGate.promise.then(() => jsonResponse({ tasks: [task, remote] }));
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();
    expect(container?.querySelector('[data-board-phase="ready"]')).not.toBeNull();

    await act(async () => {
      setInputValue(createInput(), "Rascunho em andamento");
      createInput().focus();
    });
    expect(document.activeElement).toBe(createInput());

    await rerenderBoard({ refreshToken: 1 });
    await flush(2);

    expect(listCalls).toBe(2);
    expect(container?.querySelector(".board-loading")).toBeNull();
    expect(container?.querySelector('[data-board-phase="ready"]')).not.toBeNull();
    expect(container?.querySelector('[data-task-id="t1"] .task-title')?.textContent).toBe(
      "Revisar orçamento",
    );
    expect(createInput().value).toBe("Rascunho em andamento");
    expect(document.activeElement).toBe(createInput());

    await act(async () => {
      refreshGate.resolve(jsonResponse({ tasks: [task, remote] }));
    });
    await flush();

    expect(container?.querySelector('[data-column="today"] .task-title')?.textContent).toBe(
      "Tarefa de outro aparelho",
    );
    expect(container?.querySelector(".board-loading")).toBeNull();
    expect(createInput().value).toBe("Rascunho em andamento");
    expect(document.activeElement).toBe(createInput());
    expect(container?.querySelector(".create-task-dialog")).not.toBeNull();
  });

  it("retorno à aba com 503 mantém as tarefas visíveis e com 401 limpa e encerra a sessão", async () => {
    const onSessionExpired = vi.fn();
    let listCalls = 0;
    mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        listCalls += 1;
        if (listCalls === 1) {
          return jsonResponse({ tasks: [task] });
        }
        if (listCalls === 2) {
          return jsonResponse({ error: { code: "UNAVAILABLE", message: "Indisponível." } }, 503);
        }
        return jsonResponse({ error: { code: "SESSION_REQUIRED", message: "Entre." } }, 401);
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard({ onSessionExpired });
    await flush();
    expect(container?.querySelector(".task-card")).not.toBeNull();

    await rerenderBoard({ onSessionExpired, refreshToken: 1 });
    await flush();

    expect(listCalls).toBe(2);
    expect(container?.querySelector(".board-loading")).toBeNull();
    expect(container?.querySelector('[data-board-phase="ready"]')).not.toBeNull();
    expect(container?.querySelector(".board-alert")).toBeNull();
    expect(container?.querySelector('[data-task-id="t1"] .task-title')?.textContent).toBe(
      "Revisar orçamento",
    );
    expect(onSessionExpired).not.toHaveBeenCalled();

    await rerenderBoard({ onSessionExpired, refreshToken: 2 });
    await flush();

    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(container?.querySelector(".task-card")).toBeNull();
    expect(container?.textContent).not.toContain("Revisar orçamento");
    expect(container?.querySelector(".board-alert")).toBeNull();
  });

  it("ignora a releitura atrasada da primeira mutação quando outra mutação já começou", async () => {
    const first: Task = { id: "t1", title: "Primeira", column: "backlog" };
    const second: Task = { id: "t2", title: "Segunda", column: "backlog" };
    const staleRefresh = deferred<Response>();
    const secondCreate = deferred<Response>();
    let listCalls = 0;
    let postCalls = 0;
    mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        listCalls += 1;
        if (listCalls === 1) {
          return jsonResponse({ tasks: [] });
        }
        if (listCalls === 2) {
          return staleRefresh.promise;
        }
        return jsonResponse({ tasks: [first, second] });
      }
      if (url === "/api/tasks" && init?.method === "POST") {
        postCalls += 1;
        if (postCalls === 1) {
          return jsonResponse({ task: first }, 201);
        }
        return secondCreate.promise;
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();

    await act(async () => {
      setInputValue(createInput(), "Primeira");
    });
    await act(async () => {
      buttonByText(container as HTMLElement, "Criar tarefa")?.click();
    });
    await flush();
    expect(container?.querySelector('[data-task-id="t1"]')).not.toBeNull();
    expect(listCalls).toBe(2);

    await act(async () => {
      setInputValue(createInput(), "Segunda");
    });
    await act(async () => {
      buttonByText(container as HTMLElement, "Criar tarefa")?.click();
    });
    await flush(2);
    expect(postCalls).toBe(2);

    await act(async () => {
      staleRefresh.resolve(jsonResponse({ tasks: [] }));
    });
    await flush();

    expect(container?.querySelector('[data-task-id="t1"]')).not.toBeNull();
    expect(container?.querySelector(".board-loading")).toBeNull();

    await act(async () => {
      secondCreate.resolve(jsonResponse({ task: second }, 201));
    });
    await flush();

    expect(container?.querySelectorAll(".task-card")).toHaveLength(2);
    expect(container?.querySelector('[data-task-id="t1"]')).not.toBeNull();
    expect(container?.querySelector('[data-task-id="t2"]')).not.toBeNull();
  });

  it("mostra contador n/3, bloqueia entrada local por menu sem PATCH e libera ao sair de Hoje", async () => {
    let tasks: Task[] = [
      { id: "t1", title: "Hoje 1", column: "today" },
      { id: "t2", title: "Hoje 2", column: "today" },
      { id: "t3", title: "Hoje 3", column: "today" },
      { id: "t4", title: "Origem", column: "backlog" },
    ];
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        return jsonResponse({ tasks });
      }
      if (url === "/api/tasks/t3" && init?.method === "PATCH") {
        const moved: Task = { id: "t3", title: "Hoje 3", column: "done" };
        tasks = [...tasks.filter((task) => task.id !== "t3"), moved];
        return jsonResponse({ task: moved });
      }
      if (url === "/api/tasks/t4" && init?.method === "PATCH") {
        const moved: Task = { id: "t4", title: "Origem", column: "today" };
        tasks = [...tasks.filter((task) => task.id !== "t4"), moved];
        return jsonResponse({ task: moved });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();

    const counter = container?.querySelector<HTMLElement>('[data-column="today"] .today-counter');
    expect(counter?.textContent).toBe("3/3");
    expect(counter?.getAttribute("data-limit-state")).toBe("limit");
    expect(container?.querySelector('[data-column="today"] .today-help')?.textContent).toBe(
      "Limite atingido · libere espaço em Hoje",
    );

    const origin = container?.querySelector<HTMLElement>('[data-task-id="t4"]');
    await act(async () => {
      buttonByText(origin as HTMLElement, "Mover para")?.click();
    });
    const menu = origin?.querySelector('[role="menu"]');
    const todayOption = menuItemByText(menu as HTMLElement, "Hoje");
    expect(todayOption?.textContent).toContain("3/3 · bloqueado");
    expect(menu?.textContent).toContain("Limite atingido: escolher Hoje mantém o card aqui.");
    await act(async () => {
      todayOption?.click();
    });
    await flush();

    expect(fetchSpy.mock.calls.filter(([, init]) => init?.method === "PATCH")).toHaveLength(0);
    expect(container?.querySelector(".board-alert-warning")?.textContent).toContain(
      "Hoje já tem 3 tarefas (3/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.",
    );
    expect(
      container
        ?.querySelector('[data-task-id="t4"]')
        ?.closest("section")
        ?.getAttribute("data-column"),
    ).toBe("backlog");
    expect(document.activeElement).toBe(container?.querySelector('[data-task-id="t4"]'));
    expect(counter?.textContent).toBe("3/3");

    const leaving = container?.querySelector<HTMLElement>('[data-task-id="t3"]');
    await act(async () => {
      buttonByText(leaving as HTMLElement, "Mover para")?.click();
    });
    await act(async () => {
      menuItemByText(leaving?.querySelector('[role="menu"]') as HTMLElement, "Concluído")?.click();
    });
    await flush();
    expect(counter?.textContent).toBe("2/3");
    expect(counter?.getAttribute("data-limit-state")).toBe("neutral");
    expect(container?.querySelector(".board-alert-warning")).toBeNull();

    await act(async () => {
      buttonByText(
        container?.querySelector<HTMLElement>('[data-task-id="t4"]') as HTMLElement,
        "Mover para",
      )?.click();
    });
    const originAgain = container?.querySelector<HTMLElement>('[data-task-id="t4"]');
    await act(async () => {
      menuItemByText(originAgain?.querySelector('[role="menu"]') as HTMLElement, "Hoje")?.click();
    });
    await flush();
    expect(counter?.textContent).toBe("3/3");
    expect(
      container
        ?.querySelector('[data-task-id="t4"]')
        ?.closest("section")
        ?.getAttribute("data-column"),
    ).toBe("today");
  });

  it("em 409 TODAY_LIMIT_REACHED descarta a tentativa, preserva origem e aviso e relê para 3/3 sem retry", async () => {
    const tasks: Task[] = [
      { id: "t1", title: "Hoje 1", column: "today" },
      { id: "t2", title: "Hoje 2", column: "today" },
      { id: "t4", title: "Disputada", column: "backlog" },
    ];
    let listCalls = 0;
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        listCalls += 1;
        if (listCalls >= 2) {
          return jsonResponse({
            tasks: [...tasks, { id: "t3", title: "Remota", column: "today" }],
          });
        }
        return jsonResponse({ tasks });
      }
      if (url === "/api/tasks/t4" && init?.method === "PATCH") {
        return jsonResponse(
          {
            error: {
              code: "TODAY_LIMIT_REACHED",
              message: "Hoje atingiu o limite de 3 tarefas.",
            },
          },
          409,
        );
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();
    const card = container?.querySelector<HTMLElement>('[data-task-id="t4"]');
    await act(async () => {
      buttonByText(card as HTMLElement, "Mover para")?.click();
    });
    await act(async () => {
      menuItemByText(card?.querySelector('[role="menu"]') as HTMLElement, "Hoje")?.click();
    });
    await flush();

    const patches = fetchSpy.mock.calls.filter(([, init]) => init?.method === "PATCH");
    expect(patches).toHaveLength(1);
    expect(listCalls).toBeGreaterThanOrEqual(2);
    const notice = container?.querySelector<HTMLElement>(".board-limit-notice");
    expect(notice?.getAttribute("role")).toBe("alert");
    expect(notice?.textContent).toContain(
      "Hoje já tem 3 tarefas (3/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.",
    );
    expect(container?.querySelector(".board-alert-error")).toBeNull();
    expect(buttonByText(container as HTMLElement, "Tentar novamente")).toBeUndefined();
    expect(container?.querySelector(".today-counter")?.textContent).toBe("3/3");
    const origin = container?.querySelector<HTMLElement>('[data-task-id="t4"]');
    expect(origin?.closest("section")?.getAttribute("data-column")).toBe("backlog");
    expect(document.activeElement).toBe(origin);

    await rerenderBoard({ refreshToken: 1 });
    await flush();
    expect(container?.querySelector(".today-counter")?.textContent).toBe("3/3");
    expect(container?.querySelector(".board-limit-notice")?.textContent).toContain(
      "Hoje já tem 3 tarefas (3/3).",
    );
    expect(fetchSpy.mock.calls.filter(([, init]) => init?.method === "PATCH")).toHaveLength(1);
    expect(container?.querySelector(".board-loading")).toBeNull();
  });

  it("no bloqueio local relê silenciosamente sem PATCH, mantém o aviso em 3/3 e libera quando o servidor volta a 2/3", async () => {
    const baseTasks: Task[] = [
      { id: "t1", title: "Hoje 1", column: "today" },
      { id: "t2", title: "Hoje 2", column: "today" },
      { id: "t3", title: "Hoje 3", column: "today" },
      { id: "t4", title: "Origem", column: "backlog" },
    ];
    let listCalls = 0;
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        listCalls += 1;
        if (listCalls >= 3) {
          return jsonResponse({
            tasks: [
              { id: "t1", title: "Hoje 1", column: "today" },
              { id: "t2", title: "Hoje 2", column: "today" },
              { id: "t3", title: "Hoje 3", column: "done" },
              { id: "t4", title: "Origem", column: "backlog" },
            ],
          });
        }
        return jsonResponse({ tasks: baseTasks });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();
    expect(listCalls).toBe(1);

    const openAndBlock = async () => {
      const card = container?.querySelector<HTMLElement>('[data-task-id="t4"]');
      await act(async () => {
        buttonByText(card as HTMLElement, "Mover para")?.click();
      });
      await act(async () => {
        menuItemByText(card?.querySelector('[role="menu"]') as HTMLElement, "Hoje")?.click();
      });
      await flush();
    };

    await openAndBlock();
    expect(listCalls).toBe(2);
    expect(container?.querySelector(".board-loading")).toBeNull();
    expect(container?.querySelector(".today-counter")?.textContent).toBe("3/3");
    expect(container?.querySelector(".board-limit-notice")?.textContent).toContain(
      "Hoje já tem 3 tarefas (3/3).",
    );
    expect(document.activeElement).toBe(container?.querySelector('[data-task-id="t4"]'));
    expect(fetchSpy.mock.calls.filter(([, init]) => init?.method === "PATCH")).toHaveLength(0);

    await openAndBlock();
    expect(listCalls).toBe(3);
    expect(container?.querySelector(".board-loading")).toBeNull();
    expect(container?.querySelector(".today-counter")?.textContent).toBe("2/3");
    expect(container?.querySelector(".today-counter")?.getAttribute("data-limit-state")).toBe(
      "neutral",
    );
    expect(container?.querySelector(".board-limit-notice")).toBeNull();
    expect(container?.querySelector('[data-column="today"] .today-help')).toBeNull();
    expect(fetchSpy.mock.calls.filter(([, init]) => init?.method === "PATCH")).toHaveLength(0);

    const card = container?.querySelector<HTMLElement>('[data-task-id="t4"]');
    await act(async () => {
      buttonByText(card as HTMLElement, "Mover para")?.click();
    });
    const option = menuItemByText(card?.querySelector('[role="menu"]') as HTMLElement, "Hoje");
    expect(option?.textContent).not.toContain("bloqueado");
  });

  it("no bloqueio local, 503 mantém o quadro e o aviso, e 401 encerra a sessão", async () => {
    const onSessionExpired = vi.fn();
    const tasks: Task[] = [
      { id: "t1", title: "Hoje 1", column: "today" },
      { id: "t2", title: "Hoje 2", column: "today" },
      { id: "t3", title: "Hoje 3", column: "today" },
      { id: "t4", title: "Origem", column: "backlog" },
    ];
    let listCalls = 0;
    mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        listCalls += 1;
        if (listCalls === 1) {
          return jsonResponse({ tasks });
        }
        if (listCalls === 2) {
          return jsonResponse({ error: { code: "UNAVAILABLE", message: "Indisponível." } }, 503);
        }
        return jsonResponse({ error: { code: "SESSION_REQUIRED", message: "Entre." } }, 401);
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard({ onSessionExpired });
    await flush();

    const triggerBlock = async () => {
      const card = container?.querySelector<HTMLElement>('[data-task-id="t4"]');
      await act(async () => {
        buttonByText(card as HTMLElement, "Mover para")?.click();
      });
      await act(async () => {
        menuItemByText(card?.querySelector('[role="menu"]') as HTMLElement, "Hoje")?.click();
      });
      await flush();
    };

    await triggerBlock();
    expect(listCalls).toBe(2);
    expect(container?.querySelector('[data-board-phase="ready"]')).not.toBeNull();
    expect(container?.querySelector(".board-loading")).toBeNull();
    expect(container?.querySelector(".today-counter")?.textContent).toBe("3/3");
    expect(container?.querySelector(".board-limit-notice")).not.toBeNull();
    expect(onSessionExpired).not.toHaveBeenCalled();

    await triggerBlock();
    expect(listCalls).toBe(3);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(container?.querySelector(".task-card")).toBeNull();
    expect(container?.querySelector(".board-limit-notice")).toBeNull();
  });

  it("cria card com descrição, prioridade e etiqueta sugerida da conta", async () => {
    let tasks: Task[] = [
      {
        id: "t0",
        title: "Existente",
        column: "doing",
        description: null,
        priority: null,
        label: "Casa",
      },
    ];
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        return jsonResponse({ tasks });
      }
      if (url === "/api/tasks" && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as {
          title: string;
          description: string | null;
          priority: "low" | "medium" | "high" | null;
          label: string | null;
        };
        const created: Task = {
          id: "t1",
          title: body.title,
          column: "backlog",
          description: body.description,
          priority: body.priority,
          label: body.label,
        };
        tasks = [...tasks, created];
        return jsonResponse({ task: created }, 201);
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();

    await act(async () => {
      buttonByText(container as HTMLElement, "+ Mais detalhes")?.click();
    });
    expect(container?.querySelector("#create-task-description")).not.toBeNull();
    expect(container?.querySelector(".label-suggestions")?.textContent).toContain("#Casa");

    await act(async () => {
      setInputValue(createInput(), "Nova completa");
      setTextareaValue(
        container?.querySelector<HTMLTextAreaElement>(
          "#create-task-description",
        ) as HTMLTextAreaElement,
        "Levar documentos",
      );
      buttonByText(container as HTMLElement, "Alta")?.click();
    });
    await act(async () => {
      buttonByText(container as HTMLElement, "#Casa")?.click();
    });
    expect(container?.querySelector<HTMLInputElement>("#create-task-label")?.value).toBe("Casa");

    await act(async () => {
      buttonByText(container as HTMLElement, "Criar tarefa")?.click();
    });
    await flush();

    const postBody = JSON.parse(
      String(fetchSpy.mock.calls.find(([, init]) => init?.method === "POST")?.[1]?.body),
    ) as Record<string, unknown>;
    expect(postBody).toMatchObject({
      title: "Nova completa",
      description: "Levar documentos",
      priority: "high",
      label: "Casa",
    });
    const card = container?.querySelector<HTMLElement>('[data-task-id="t1"]');
    expect(card?.querySelector(".task-title")?.textContent).toBe("Nova completa");
    expect(card?.querySelector(".task-description")?.textContent).toBe("Levar documentos");
    expect(card?.querySelector(".task-priority")?.textContent).toBe("Alta");
    expect(card?.querySelector(".task-label")?.textContent).toBe("#Casa");
    expect(container?.querySelector(".create-task-dialog")).toBeNull();
    expect(container?.querySelector("#create-task-description")).toBeNull();
  });

  it("preserva campos opcionais em erro de título e nos limites de 500/30", async () => {
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        return jsonResponse({ tasks: [] });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();
    await act(async () => {
      buttonByText(container as HTMLElement, "+ Mais detalhes")?.click();
    });
    const description = container?.querySelector<HTMLTextAreaElement>(
      "#create-task-description",
    ) as HTMLTextAreaElement;
    const label = container?.querySelector<HTMLInputElement>(
      "#create-task-label",
    ) as HTMLInputElement;
    await act(async () => {
      setTextareaValue(description, "Descrição preservada");
      setInputValue(label, "Casa");
      buttonByText(container as HTMLElement, "Média")?.click();
    });
    await act(async () => {
      buttonByText(container as HTMLElement, "Criar tarefa")?.click();
    });
    await flush();

    expect(container?.querySelector("#task-title-error")?.textContent).toBe(
      "Informe um título para criar a tarefa.",
    );
    expect(document.activeElement).toBe(createInput());
    expect(container?.querySelector<HTMLTextAreaElement>("#create-task-description")?.value).toBe(
      "Descrição preservada",
    );
    expect(label.value).toBe("Casa");
    expect(buttonByText(container as HTMLElement, "Média")?.getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(fetchSpy.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(0);

    await act(async () => {
      setInputValue(createInput(), "Limites");
      setTextareaValue(description, "a".repeat(501));
    });
    await act(async () => {
      buttonByText(container as HTMLElement, "Criar tarefa")?.click();
    });
    await flush();
    expect(container?.querySelector("[id$='-description-error']")?.textContent).toContain(
      "500 caracteres",
    );
    expect(document.activeElement).toBe(description);
    expect(label.value).toBe("Casa");
    expect(fetchSpy.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(0);

    await act(async () => {
      setTextareaValue(description, "a".repeat(500));
      setInputValue(label, "b".repeat(31));
    });
    await act(async () => {
      buttonByText(container as HTMLElement, "Criar tarefa")?.click();
    });
    await flush();
    expect(container?.querySelector("[id$='-label-error']")?.textContent).toContain(
      "30 caracteres",
    );
    expect(document.activeElement).toBe(label);
    expect(fetchSpy.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(0);
  });

  it("edita card legado, cancela sem PUT e em falha preserva o formulário com retry do mesmo operationId", async () => {
    let tasks: Task[] = [{ id: "t1", title: "Legado", column: "backlog" }];
    let putCalls = 0;
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        return jsonResponse({ tasks });
      }
      if (url === "/api/tasks/t1/details" && init?.method === "PUT") {
        putCalls += 1;
        if (putCalls === 1) {
          return jsonResponse({ error: { code: "UNAVAILABLE", message: "Indisponível." } }, 503);
        }
        const body = JSON.parse(String(init.body)) as {
          title: string;
          description: string | null;
          priority: "low" | "medium" | "high" | null;
          label: string | null;
        };
        const edited: Task = {
          id: "t1",
          title: body.title,
          column: "backlog",
          description: body.description,
          priority: body.priority,
          label: body.label,
        };
        tasks = [edited];
        return jsonResponse({ task: edited });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();
    const openEditor = async () => {
      const card = container?.querySelector<HTMLElement>('[data-task-id="t1"]');
      await act(async () => {
        buttonByText(card as HTMLElement, "Editar")?.click();
      });
    };
    const dialog = () => container?.querySelector<HTMLElement>("dialog.task-dialog") ?? null;

    await openEditor();
    expect(dialog()?.textContent).toContain("Editar tarefa");
    expect(dialog()?.querySelector<HTMLInputElement>('input[name="title"]')?.value).toBe("Legado");
    expect(
      dialog()?.querySelector<HTMLTextAreaElement>('textarea[name="description"]')?.value,
    ).toBe("");
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Cancelar")?.click();
    });
    await flush();
    expect(dialog()).toBeNull();
    expect(putCalls).toBe(0);

    await openEditor();
    const titleInput = dialog()?.querySelector<HTMLInputElement>('input[name="title"]');
    const descInput = dialog()?.querySelector<HTMLTextAreaElement>('textarea[name="description"]');
    const labelInput = dialog()?.querySelector<HTMLInputElement>('input[name="label"]');
    await act(async () => {
      setInputValue(titleInput as HTMLInputElement, "Editado");
      setTextareaValue(descInput as HTMLTextAreaElement, "Nova descrição");
      setInputValue(labelInput as HTMLInputElement, "Casa");
      buttonByText(dialog() as HTMLElement, "Alta")?.click();
    });
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Salvar tarefa")?.click();
    });
    await flush();

    expect(dialog()).not.toBeNull();
    expect(dialog()?.querySelector("[role='alert']")?.textContent).toContain(
      "Não foi possível salvar as alterações da tarefa.",
    );
    expect(dialog()?.querySelector<HTMLInputElement>('input[name="title"]')?.value).toBe("Editado");
    expect(
      dialog()?.querySelector<HTMLTextAreaElement>('textarea[name="description"]')?.value,
    ).toBe("Nova descrição");
    expect(container?.querySelector('[data-task-id="t1"] .task-title')?.textContent).toBe("Legado");

    await act(async () => {
      buttonByText(
        dialog()?.querySelector("[role='alert']") as HTMLElement,
        "Tentar novamente",
      )?.click();
    });
    await flush();

    expect(dialog()).toBeNull();
    const putBodies = fetchSpy.mock.calls
      .filter(([, init]) => init?.method === "PUT")
      .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);
    expect(putBodies).toHaveLength(2);
    expect(putBodies[1]).toEqual(putBodies[0]);
    expect(putBodies[0]).toMatchObject({
      title: "Editado",
      description: "Nova descrição",
      priority: "high",
      label: "Casa",
    });
    const card = container?.querySelector<HTMLElement>('[data-task-id="t1"]');
    expect(card?.querySelector(".task-title")?.textContent).toBe("Editado");
    expect(card?.querySelector(".task-description")?.textContent).toBe("Nova descrição");
    expect(card?.querySelector(".task-priority")?.textContent).toBe("Alta");
    expect(card?.querySelector(".task-label")?.textContent).toBe("#Casa");
    expect(card?.querySelector(".task-card")?.parentElement).not.toBeNull();
    expect(container?.querySelector(".board-success")?.textContent).toBe(
      "Tarefa atualizada e sincronizada com sua conta.",
    );
  });

  it("exclusão em Hoje acima do limite: 5→4 e 4→3 seguem bloqueando, 3→2 libera e cancelar nunca envia DELETE", async () => {
    let tasks: Task[] = [
      { id: "t1", title: "Hoje 1", column: "today" },
      { id: "t2", title: "Hoje 2", column: "today" },
      { id: "t3", title: "Hoje 3", column: "today" },
      { id: "t4", title: "Hoje 4", column: "today" },
      { id: "t5", title: "Hoje 5", column: "today" },
      { id: "b1", title: "Esperando vaga", column: "backlog" },
    ];
    let deleteCalls = 0;
    mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        return jsonResponse({ tasks });
      }
      const deleteMatch = /^\/api\/tasks\/(t\d)$/u.exec(url);
      if (deleteMatch && init?.method === "DELETE") {
        deleteCalls += 1;
        const id = deleteMatch[1] as string;
        tasks = tasks.filter((task) => task.id !== id);
        return jsonResponse({ deletedId: id });
      }
      if (url === "/api/tasks/b1" && init?.method === "PATCH") {
        const current = tasks.find((task) => task.id === "b1") as Task;
        const moved: Task = { ...current, column: "today" };
        tasks = tasks.map((task) => (task.id === "b1" ? moved : task));
        return jsonResponse({ task: moved });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();
    const counter = () =>
      container?.querySelector('[data-column="today"] .today-counter')?.textContent;
    const todayState = () =>
      container
        ?.querySelector('[data-column="today"] .today-counter')
        ?.getAttribute("data-limit-state");
    const dialog = () => container?.querySelector<HTMLElement>("dialog.delete-dialog") ?? null;
    const openDelete = async (id: string) => {
      const card = container?.querySelector<HTMLElement>(`[data-task-id="${id}"]`);
      await act(async () => {
        buttonByText(card as HTMLElement, "Excluir")?.click();
      });
    };
    const todayOptionText = async () => {
      const backlogCard = container?.querySelector<HTMLElement>('[data-task-id="b1"]');
      await act(async () => {
        buttonByText(backlogCard as HTMLElement, "Mover para")?.click();
      });
      return menuItemByText(backlogCard as HTMLElement, "Hoje")?.textContent ?? "";
    };

    expect(counter()).toBe("5/3");
    expect(todayState()).toBe("over");

    // 5 → 4: continua acima do limite, nenhuma vaga prometida.
    await openDelete("t1");
    expect(dialog()?.textContent).toContain("Coluna atual: Hoje (5/3)");
    expect(dialog()?.textContent).toContain("cairá de 5/3 para 4/3");
    expect(dialog()?.textContent).toContain("ainda é 3 ou mais");
    expect(dialog()?.textContent).toContain("novas entradas em Hoje continuarão bloqueadas");
    expect(dialog()?.textContent).not.toContain("nova entrada em Hoje será liberada");
    expect(dialog()?.textContent).not.toContain("nova vaga");
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Cancelar")?.click();
    });
    await flush();
    expect(dialog()).toBeNull();
    expect(deleteCalls).toBe(0);
    expect(container?.querySelector('[data-task-id="t1"]')).not.toBeNull();
    expect(counter()).toBe("5/3");

    await openDelete("t1");
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Confirmar exclusão")?.click();
    });
    await flush();
    expect(deleteCalls).toBe(1);
    expect(dialog()).toBeNull();
    expect(container?.querySelector('[data-task-id="t1"]')).toBeNull();
    expect(counter()).toBe("4/3");
    expect(todayState()).toBe("over");
    expect(await todayOptionText()).toContain("4/3 · bloqueado");
    await act(async () => {
      buttonByText(container as HTMLElement, "Mover para")?.click();
    });

    // 4 → 3: atinge o limite, novas entradas seguem bloqueadas.
    await openDelete("t2");
    expect(dialog()?.textContent).toContain("Coluna atual: Hoje (4/3)");
    expect(dialog()?.textContent).toContain("cairá de 4/3 para 3/3");
    expect(dialog()?.textContent).toContain("ainda é 3 ou mais");
    expect(dialog()?.textContent).toContain("novas entradas em Hoje continuarão bloqueadas");
    expect(dialog()?.textContent).not.toContain("nova entrada em Hoje será liberada");
    expect(dialog()?.textContent).not.toContain("nova vaga");
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Cancelar")?.click();
    });
    await flush();
    expect(dialog()).toBeNull();
    expect(deleteCalls).toBe(1);
    expect(container?.querySelector('[data-task-id="t2"]')).not.toBeNull();
    expect(counter()).toBe("4/3");

    await openDelete("t2");
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Confirmar exclusão")?.click();
    });
    await flush();
    expect(deleteCalls).toBe(2);
    expect(dialog()).toBeNull();
    expect(container?.querySelector('[data-task-id="t2"]')).toBeNull();
    expect(counter()).toBe("3/3");
    expect(todayState()).toBe("limit");
    expect(await todayOptionText()).toContain("3/3 · bloqueado");
    await act(async () => {
      buttonByText(container as HTMLElement, "Mover para")?.click();
    });

    // 3 → 2: abaixo do limite, nova entrada é liberada.
    await openDelete("t3");
    expect(dialog()?.textContent).toContain("Coluna atual: Hoje (3/3)");
    expect(dialog()?.textContent).toContain("cairá de 3/3 para 2/3");
    expect(dialog()?.textContent).toContain("nova entrada em Hoje será liberada");
    expect(dialog()?.textContent).not.toContain("continuarão bloqueadas");
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Cancelar")?.click();
    });
    await flush();
    expect(dialog()).toBeNull();
    expect(deleteCalls).toBe(2);
    expect(container?.querySelector('[data-task-id="t3"]')).not.toBeNull();
    expect(counter()).toBe("3/3");

    await openDelete("t3");
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Confirmar exclusão")?.click();
    });
    await flush();
    expect(deleteCalls).toBe(3);
    expect(dialog()).toBeNull();
    expect(container?.querySelector('[data-task-id="t3"]')).toBeNull();
    expect(counter()).toBe("2/3");
    expect(todayState()).toBe("neutral");
    const optionText = await todayOptionText();
    expect(optionText).not.toContain("bloqueado");
    const option = menuItemByText(
      container?.querySelector<HTMLElement>('[data-task-id="b1"]') as HTMLElement,
      "Hoje",
    );
    await act(async () => {
      option?.click();
    });
    await flush(10);
    expect(counter()).toBe("3/3");
    expect(
      container
        ?.querySelector('[data-task-id="b1"]')
        ?.closest("section")
        ?.getAttribute("data-column"),
    ).toBe("today");
  });

  it("exclui somente após confirmação, preserva em falha com retry e libera Hoje 3/3 → 2/3", async () => {
    let tasks: Task[] = [
      { id: "t1", title: "Hoje 1", column: "today" },
      { id: "t2", title: "Hoje 2", column: "today" },
      { id: "t3", title: "Hoje 3", column: "today" },
      { id: "t4", title: "Nova", column: "backlog" },
    ];
    let deleteCalls = 0;
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        return jsonResponse({ tasks });
      }
      if (url === "/api/tasks/t1" && init?.method === "DELETE") {
        deleteCalls += 1;
        if (deleteCalls === 1) {
          return jsonResponse({ error: { code: "UNAVAILABLE", message: "Indisponível." } }, 503);
        }
        tasks = tasks.filter((task) => task.id !== "t1");
        return jsonResponse({ deletedId: "t1" });
      }
      if (url === "/api/tasks/t4" && init?.method === "PATCH") {
        const current = tasks.find((task) => task.id === "t4") as Task;
        const moved: Task = { ...current, column: "today" };
        tasks = [...tasks.filter((task) => task.id !== "t4"), moved];
        return jsonResponse({ task: moved });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();
    const counter = () =>
      container?.querySelector('[data-column="today"] .today-counter')?.textContent;
    expect(counter()).toBe("3/3");
    const openDelete = async () => {
      const card = container?.querySelector<HTMLElement>('[data-task-id="t1"]');
      await act(async () => {
        buttonByText(card as HTMLElement, "Excluir")?.click();
      });
    };
    const dialog = () => container?.querySelector<HTMLElement>("dialog.delete-dialog") ?? null;

    await openDelete();
    expect(dialog()?.textContent).toContain("Excluir esta tarefa?");
    expect(dialog()?.textContent).toContain("3/3");
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Cancelar")?.click();
    });
    await flush();
    expect(dialog()).toBeNull();
    expect(deleteCalls).toBe(0);
    expect(container?.querySelector('[data-task-id="t1"]')).not.toBeNull();

    await openDelete();
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Confirmar exclusão")?.click();
    });
    await flush();
    expect(dialog()).not.toBeNull();
    expect(dialog()?.querySelector("[role='alert']")?.textContent).toContain(
      "Não foi possível excluir a tarefa.",
    );
    expect(container?.querySelector('[data-task-id="t1"]')).not.toBeNull();
    expect(counter()).toBe("3/3");

    await act(async () => {
      buttonByText(
        dialog()?.querySelector("[role='alert']") as HTMLElement,
        "Tentar novamente",
      )?.click();
    });
    await flush();
    expect(dialog()).toBeNull();
    expect(container?.querySelector('[data-task-id="t1"]')).toBeNull();
    expect(counter()).toBe("2/3");
    expect(container?.querySelector(".board-limit-notice")).toBeNull();
    expect(container?.querySelector(".today-help")).toBeNull();
    expect(container?.querySelector(".board-success")?.textContent).toBe(
      "Tarefa excluída e sincronizada com sua conta.",
    );
    const deleteBodies = fetchSpy.mock.calls
      .filter(([, init]) => init?.method === "DELETE")
      .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);
    expect(deleteBodies).toHaveLength(2);
    expect(deleteBodies[1]).toEqual(deleteBodies[0]);
    expect(container?.querySelectorAll('[data-column="today"] .task-card')).toHaveLength(2);

    const moveCard = container?.querySelector<HTMLElement>('[data-task-id="t4"]');
    await act(async () => {
      buttonByText(moveCard as HTMLElement, "Mover para")?.click();
    });
    const todayItem = [
      ...(moveCard?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []),
    ].find((item) => item.textContent?.includes("Hoje"));
    expect(todayItem?.textContent).not.toContain("bloqueado");
    await act(async () => {
      todayItem?.click();
    });
    await flush(10);
    expect(counter()).toBe("3/3");
    expect(
      container
        ?.querySelector('[data-task-id="t4"]')
        ?.closest("section")
        ?.getAttribute("data-column"),
    ).toBe("today");
  });

  it("filtra por busca, prioridade e etiqueta combinadas, mantém o total real de Hoje e mostra nenhum resultado com Limpar filtros", async () => {
    const tasks: Task[] = [
      {
        id: "t1",
        title: "Revisar orçamento mensal",
        column: "today",
        description: "Conferir despesas fixas do mês",
        priority: "high",
        label: "Casa",
      },
      {
        id: "t2",
        title: "Responder e-mails da escola",
        column: "today",
        description: "Confirmar reunião de quinta",
        priority: "low",
        label: "Família",
      },
      { id: "t3", title: "Fazer compras da semana", column: "today" },
      {
        id: "t4",
        title: "Planejar viagem de férias",
        column: "backlog",
        description: "Listar datas e orçamento estimado",
        priority: "medium",
        label: "Pessoal",
      },
      {
        id: "t5",
        title: "Orçamento da casa",
        column: "backlog",
        description: "Revisar contas",
        priority: "high",
        label: "Trabalho",
      },
      { id: "t6", title: "Trocar lâmpada", column: "done" },
    ];
    mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        return jsonResponse({ tasks });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();
    const search = () => container?.querySelector<HTMLInputElement>("#board-filter-search");
    const priorityFilter = () =>
      container?.querySelector<HTMLSelectElement>("#board-filter-priority");
    const labelFilter = () => container?.querySelector<HTMLSelectElement>("#board-filter-label");
    const counter = () =>
      container?.querySelector('[data-column="today"] .today-counter')?.textContent;
    const cardTitles = () =>
      [...(container?.querySelectorAll(".task-card .task-title") ?? [])].map(
        (title) => title.textContent,
      );
    const changeSearch = async (value: string) => {
      await act(async () => {
        setInputValue(search() as HTMLInputElement, value);
      });
    };
    const changePriority = async (value: string) => {
      await act(async () => {
        setSelectValue(priorityFilter() as HTMLSelectElement, value);
      });
    };
    const changeLabel = async (value: string) => {
      await act(async () => {
        setSelectValue(labelFilter() as HTMLSelectElement, value);
      });
    };

    expect(search()).not.toBeNull();
    expect(priorityFilter()?.value).toBe("");
    expect(labelFilter()?.value).toBe("");
    expect([...(labelFilter()?.options ?? [])].map((option) => option.textContent)).toEqual([
      "Todas",
      "#Casa",
      "#Família",
      "#Pessoal",
      "#Trabalho",
    ]);
    const clearButton = container?.querySelector<HTMLButtonElement>(".filter-clear");
    expect(clearButton?.textContent).toBe("Limpar filtros");
    expect(clearButton?.disabled).toBe(true);
    expect(container?.querySelector(".board-filter-banner")).toBeNull();
    expect(container?.querySelector(".today-filter-help")).toBeNull();
    expect(counter()).toBe("3/3");
    expect(cardTitles()).toEqual([
      "Planejar viagem de férias",
      "Orçamento da casa",
      "Revisar orçamento mensal",
      "Responder e-mails da escola",
      "Fazer compras da semana",
      "Trocar lâmpada",
    ]);

    await changeSearch("ORÇAMENTO");
    expect(cardTitles()).toEqual([
      "Planejar viagem de férias",
      "Orçamento da casa",
      "Revisar orçamento mensal",
    ]);
    expect(counter()).toBe("3/3");
    expect(
      container
        ?.querySelector('[data-column="today"] .today-counter')
        ?.getAttribute("data-limit-state"),
    ).toBe("limit");
    expect(container?.querySelector(".today-filter-help")?.textContent).toBe(
      "Mostrando 1 de 3 tarefas salvas em Hoje (filtro ativo).",
    );
    expect(container?.querySelector(".board-filter-banner")?.textContent).toBe(
      "Filtro ativo: mostrando 3 de 6 tarefas. O contador de Hoje (3/3) continua exibindo o total real salvo na conta (não apenas os cards filtrados).",
    );
    expect(clearButton?.disabled).toBe(false);
    expect(container?.querySelector(".filter-status")).toBeNull();

    await changePriority("high");
    expect(cardTitles()).toEqual(["Orçamento da casa", "Revisar orçamento mensal"]);
    expect(container?.querySelector(".filter-status")).toBeNull();
    expect(container?.querySelector(".board-filter-banner")?.textContent).toContain(
      "mostrando 2 de 6 tarefas",
    );

    await changeLabel("Casa");
    expect(cardTitles()).toEqual(["Revisar orçamento mensal"]);
    expect(counter()).toBe("3/3");
    expect(container?.querySelector(".filter-status")).toBeNull();
    expect(container?.querySelector(".board-filter-banner")?.textContent).toContain(
      "mostrando 1 de 6 tarefas",
    );
    expect(container?.querySelector('[data-column="backlog"] .column-empty')?.textContent).toBe(
      "Nenhum resultado em Backlog",
    );
    expect(container?.querySelector('[data-column="doing"] .column-empty')?.textContent).toBe(
      "Nenhum resultado em Em andamento",
    );
    expect(container?.querySelector('[data-column="done"] .column-empty')?.textContent).toBe(
      "Nenhum resultado em Concluído",
    );

    await changeSearch("xyz");
    expect(cardTitles()).toEqual([]);
    expect(container?.querySelector(".filter-empty-title")?.textContent).toBe(
      "Nenhuma tarefa encontrada para “xyz” + Alta + #Casa.",
    );
    expect(container?.querySelector(".filter-empty-help")?.textContent).toBe(
      "Tente outro termo de busca ou limpe os filtros para ver todo o quadro novamente.",
    );
    expect(container?.querySelectorAll(".filter-empty button")).toHaveLength(0);
    const filterButtons = [...(container?.querySelectorAll(".board-filters button") ?? [])];
    expect(filterButtons.map((button) => button.textContent)).toEqual(["Limpar filtros"]);
    expect((filterButtons[0] as HTMLButtonElement | undefined)?.disabled).toBe(false);
    expect(counter()).toBe("3/3");
    expect(container?.querySelector(".today-filter-help")?.textContent).toBe(
      "Mostrando 0 de 3 tarefas salvas em Hoje (filtro ativo).",
    );
    expect(container?.querySelector(".board-filter-banner")?.textContent).toContain(
      "mostrando 0 de 6 tarefas. O contador de Hoje (3/3)",
    );
    expect(container?.querySelector('[data-column="today"] .column-empty')?.textContent).toBe(
      "Nenhum resultado em Hoje",
    );

    await act(async () => {
      buttonByText(container as HTMLElement, "Limpar filtros")?.click();
    });
    await flush();
    expect(search()?.value).toBe("");
    expect(priorityFilter()?.value).toBe("");
    expect(labelFilter()?.value).toBe("");
    expect(container?.querySelector(".board-filter-banner")).toBeNull();
    expect(container?.querySelector(".filter-empty")).toBeNull();
    expect(container?.querySelector(".today-filter-help")).toBeNull();
    expect(container?.querySelector(".board-filters .filter-clear")?.textContent).toBe(
      "Limpar filtros",
    );
    expect(
      container?.querySelector<HTMLButtonElement>(".board-filters .filter-clear")?.disabled,
    ).toBe(true);
    expect(cardTitles()).toHaveLength(6);
    expect(counter()).toBe("3/3");

    await changeSearch("CONFERIR despesas");
    expect(cardTitles()).toEqual(["Revisar orçamento mensal"]);
    await changeSearch("confirmar reunião");
    expect(cardTitles()).toEqual(["Responder e-mails da escola"]);
    await changeSearch("orcamento");
    expect(cardTitles()).toEqual([]);
    expect(container?.querySelector(".filter-empty-title")?.textContent).toBe(
      "Nenhuma tarefa encontrada para “orcamento”.",
    );
  });

  it("Hoje 3/3 com só 1 card visível continua bloqueando entrada, e editar/excluir sob filtro preserva critérios", async () => {
    let tasks: Task[] = [
      {
        id: "t1",
        title: "Revisar orçamento",
        column: "today",
        description: "Conferir despesas",
        priority: "high",
        label: "Casa",
      },
      { id: "t2", title: "Responder e-mails", column: "today", priority: "low", label: "Família" },
      { id: "t3", title: "Fazer compras", column: "today" },
      {
        id: "t4",
        title: "Orçamento da casa",
        column: "backlog",
        description: "Revisar contas",
        priority: "high",
        label: "Casa",
      },
      {
        id: "t5",
        title: "Planejar viagem",
        column: "backlog",
        priority: "medium",
        label: "Pessoal",
      },
    ];
    let patchCalls = 0;
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        return jsonResponse({ tasks });
      }
      if (url === "/api/tasks/t1/details" && init?.method === "PUT") {
        const body = JSON.parse(String(init.body)) as {
          title: string;
          description: string | null;
          priority: "high" | null;
          label: string | null;
        };
        const updated: Task = {
          id: "t1",
          column: "today",
          title: body.title,
          description: body.description,
          priority: body.priority,
          label: body.label,
        };
        tasks = tasks.map((task) => (task.id === "t1" ? updated : task));
        return jsonResponse({ task: updated });
      }
      if (url === "/api/tasks/t1" && init?.method === "DELETE") {
        tasks = tasks.filter((task) => task.id !== "t1");
        return jsonResponse({ deletedId: "t1" });
      }
      if (url === "/api/tasks/t4" && init?.method === "PATCH") {
        patchCalls += 1;
        const current = tasks.find((task) => task.id === "t4") as Task;
        const moved: Task = { ...current, column: "today" };
        tasks = tasks.map((task) => (task.id === "t4" ? moved : task));
        return jsonResponse({ task: moved });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    await flush();
    const search = container?.querySelector<HTMLInputElement>(
      "#board-filter-search",
    ) as HTMLInputElement;
    const priorityFilter = container?.querySelector<HTMLSelectElement>(
      "#board-filter-priority",
    ) as HTMLSelectElement;
    const labelFilter = container?.querySelector<HTMLSelectElement>(
      "#board-filter-label",
    ) as HTMLSelectElement;
    const counter = () =>
      container?.querySelector('[data-column="today"] .today-counter')?.textContent;
    const todayState = () =>
      container
        ?.querySelector('[data-column="today"] .today-counter')
        ?.getAttribute("data-limit-state");
    const cardTitles = () =>
      [...(container?.querySelectorAll(".task-card .task-title") ?? [])].map(
        (title) => title.textContent,
      );

    await act(async () => {
      setInputValue(search, "orçamento");
      setSelectValue(priorityFilter, "high");
      setSelectValue(labelFilter, "Casa");
    });
    expect(cardTitles()).toEqual(["Orçamento da casa", "Revisar orçamento"]);
    expect(counter()).toBe("3/3");
    expect(todayState()).toBe("limit");
    expect(container?.querySelector(".today-filter-help")?.textContent).toBe(
      "Mostrando 1 de 3 tarefas salvas em Hoje (filtro ativo).",
    );

    const backlogCard = container?.querySelector<HTMLElement>('[data-task-id="t4"]');
    await act(async () => {
      buttonByText(backlogCard as HTMLElement, "Mover para")?.click();
    });
    const blockedOption = menuItemByText(backlogCard as HTMLElement, "Hoje");
    expect(blockedOption?.textContent).toContain("3/3 · bloqueado");
    await act(async () => {
      blockedOption?.click();
    });
    await flush(10);
    expect(container?.querySelector(".board-limit-notice")?.textContent).toBe(
      "Hoje já tem 3 tarefas (3/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.",
    );
    expect(patchCalls).toBe(0);
    expect(
      container
        ?.querySelector('[data-task-id="t4"]')
        ?.closest("section")
        ?.getAttribute("data-column"),
    ).toBe("backlog");
    expect(counter()).toBe("3/3");

    const todayCard = container?.querySelector<HTMLElement>('[data-task-id="t1"]');
    await act(async () => {
      buttonByText(todayCard as HTMLElement, "Editar")?.click();
    });
    const editDialog = container?.querySelector<HTMLElement>("dialog");
    const titleInput = editDialog?.querySelector<HTMLInputElement>('input[name="title"]');
    expect(titleInput).not.toBeNull();
    await act(async () => {
      setInputValue(titleInput as HTMLInputElement, "Revisar orçamento anual");
    });
    await act(async () => {
      buttonByText(editDialog as HTMLElement, "Salvar tarefa")?.click();
    });
    await flush(10);
    expect(cardTitles()).toEqual(["Orçamento da casa", "Revisar orçamento anual"]);
    expect(search.value).toBe("orçamento");
    expect(priorityFilter.value).toBe("high");
    expect(labelFilter.value).toBe("Casa");
    expect(counter()).toBe("3/3");
    expect(container?.querySelector(".board-success")?.textContent).toBe(
      "Tarefa atualizada e sincronizada com sua conta.",
    );

    const editedCard = container?.querySelector<HTMLElement>('[data-task-id="t1"]');
    await act(async () => {
      buttonByText(editedCard as HTMLElement, "Excluir")?.click();
    });
    const deleteDialog = container?.querySelector<HTMLElement>("dialog.delete-dialog");
    expect(deleteDialog?.textContent).toContain("Coluna atual: Hoje (3/3)");
    await act(async () => {
      buttonByText(deleteDialog as HTMLElement, "Confirmar exclusão")?.click();
    });
    await flush(10);
    expect(container?.querySelector('[data-task-id="t1"]')).toBeNull();
    expect(cardTitles()).toEqual(["Orçamento da casa"]);
    expect(counter()).toBe("2/3");
    expect(todayState()).toBe("neutral");
    expect(container?.querySelector(".today-filter-help")?.textContent).toBe(
      "Mostrando 0 de 2 tarefas salvas em Hoje (filtro ativo).",
    );
    expect(search.value).toBe("orçamento");
    expect(priorityFilter.value).toBe("high");
    expect(labelFilter.value).toBe("Casa");
    expect(container?.querySelector(".board-filter-banner")?.textContent).toContain(
      "mostrando 1 de 4 tarefas. O contador de Hoje (2/3)",
    );

    await act(async () => {
      buttonByText(container as HTMLElement, "Limpar filtros")?.click();
    });
    await flush();
    expect(cardTitles()).toEqual([
      "Orçamento da casa",
      "Planejar viagem",
      "Responder e-mails",
      "Fazer compras",
    ]);
    expect(counter()).toBe("2/3");
    const waitingCard = container?.querySelector<HTMLElement>('[data-task-id="t4"]');
    await act(async () => {
      buttonByText(waitingCard as HTMLElement, "Mover para")?.click();
    });
    const freeOption = menuItemByText(waitingCard as HTMLElement, "Hoje");
    expect(freeOption?.textContent).not.toContain("bloqueado");
    await act(async () => {
      freeOption?.click();
    });
    await flush(10);
    expect(patchCalls).toBe(1);
    expect(counter()).toBe("3/3");
    expect(todayState()).toBe("limit");
    expect(
      [...(container?.querySelectorAll('[data-column="today"] .task-title') ?? [])].map(
        (title) => title.textContent,
      ),
    ).toEqual(["Responder e-mails", "Fazer compras", "Orçamento da casa"]);
    expect(fetchSpy).toHaveBeenCalled();
  });

  it("distingue quadro vazio de nenhum resultado e não mostra a barra de filtros durante o loading", async () => {
    const pending = deferred<Response>();
    let resolved = false;
    mockFetch((url) => {
      if (url === "/api/tasks") {
        if (!resolved) {
          return pending.promise;
        }
        return jsonResponse({ tasks: [] });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderBoard();
    expect(container?.querySelector(".board-filters")).toBeNull();
    expect(container?.querySelector('[data-board-phase="loading"]')).not.toBeNull();
    resolved = true;
    await act(async () => {
      pending.resolve(jsonResponse({ tasks: [] }));
    });
    await flush(10);
    expect(container?.querySelector(".board-filters")).not.toBeNull();
    expect(container?.querySelector(".empty-banner")?.textContent).toBe(
      "Seu quadro está vazio. Crie sua primeira tarefa acima para começar.",
    );
    const search = container?.querySelector<HTMLInputElement>(
      "#board-filter-search",
    ) as HTMLInputElement;
    await act(async () => {
      setInputValue(search, "nada");
    });
    expect(container?.querySelector(".filter-empty")).toBeNull();
    expect(container?.querySelector(".empty-banner")).not.toBeNull();
    expect(container?.querySelector('[data-column="backlog"] .column-empty')?.textContent).toBe(
      "Nenhuma tarefa em Backlog",
    );
  });

  it("diálogo de criação abre por + Nova tarefa, foca o título, fecha em Cancelar devolvendo foco e preserva rascunho", async () => {
    mockFetch((url) => {
      if (url === "/api/tasks") {
        return jsonResponse({ tasks: [] });
      }
      throw new Error(`URL inesperada: ${url}`);
    });
    await renderBoard();
    await flush();
    expect(container?.querySelector("#task-title")).toBeNull();
    const trigger = container?.querySelector<HTMLButtonElement>(".new-task-button");
    expect(trigger?.textContent).toBe("+ Nova tarefa");
    trigger?.focus();
    await act(async () => {
      trigger?.click();
    });
    expect(container?.querySelector("dialog.create-task-dialog")).not.toBeNull();
    expect(container?.querySelector("dialog.create-task-dialog h2")?.textContent).toBe(
      "Nova tarefa",
    );
    expect(document.activeElement?.id).toBe("task-title");
    await act(async () => {
      setInputValue(createInput(), "Rascunho preservado");
    });
    await act(async () => {
      buttonByText(
        container?.querySelector("dialog.create-task-dialog") as HTMLElement,
        "Cancelar",
      )?.click();
    });
    await flush();
    expect(container?.querySelector("dialog.create-task-dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    trigger?.focus();
    await act(async () => {
      trigger?.click();
    });
    expect(createInput().value).toBe("Rascunho preservado");
    expect(container?.querySelector(".task-form")?.textContent).not.toContain(
      "A nova tarefa entra em Backlog",
    );
  });
});
