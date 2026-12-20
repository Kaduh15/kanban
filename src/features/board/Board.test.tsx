import { act } from "react";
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

function buttonByText(scope: ParentNode, text: string): HTMLButtonElement | undefined {
  return [...scope.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === text,
  );
}

function menuItemByText(scope: ParentNode, text: string): HTMLButtonElement | undefined {
  return [...scope.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find((item) =>
    item.textContent?.includes(text),
  );
}

function createInput(): HTMLInputElement {
  const input = container?.querySelector<HTMLInputElement>("#task-title");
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

    expect(submit?.disabled).toBe(false);
    expect(createInput().value).toBe("");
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

  it("retorno à aba atualiza em silêncio sem esqueleto, sem perder foco, rascunho ou menu aberto", async () => {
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

    const card = container?.querySelector<HTMLElement>('[data-task-id="t1"]');
    await act(async () => {
      buttonByText(card as HTMLElement, "Mover para")?.click();
    });
    expect(card?.querySelector('[role="menu"]')).not.toBeNull();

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
    expect(card?.querySelector('[role="menu"]')).not.toBeNull();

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
    expect(card?.querySelector('[role="menu"]')).not.toBeNull();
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
});
