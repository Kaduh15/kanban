import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEY } from "../storage";
import { ImportOffer } from "./ImportOffer";
import { IMPORT_STATE_KEY } from "./storage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const IMPORT_ERROR = "Não foi possível importar as tarefas antigas. Nada foi apagado.";
const CLEANUP_REMOVE_ERROR =
  "As tarefas foram importadas, mas não foi possível remover a cópia local deste navegador. Ela não será importada novamente.";
const CLEANUP_CHANGED_ERROR =
  "As tarefas foram importadas, mas a cópia local foi mantida porque o conteúdo mudou neste navegador. Ela não será importada novamente.";

const TASKS = [
  { id: "old-1", title: "Revisar orçamento", column: "backlog" },
  { id: "old-2", title: "Responder e-mails", column: "today" },
  { id: "old-3", title: "Pagar conta", column: "done" },
] as const;

const RAW = JSON.stringify({ version: 1, tasks: TASKS });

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
  window.sessionStorage.clear();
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

async function renderOffer(props: Partial<Parameters<typeof ImportOffer>[0]> = {}) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(<ImportOffer userId="u1" {...props} />);
  });
  await flush(2);
}

async function unmountOffer() {
  if (root !== null) {
    await act(async () => {
      root?.unmount();
    });
  }
  container?.remove();
  root = null;
  container = null;
}

function dialog(): HTMLElement | null {
  return container?.querySelector<HTMLElement>("dialog") ?? null;
}

function buttonByText(scope: ParentNode, text: string): HTMLButtonElement | undefined {
  return [...scope.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === text,
  );
}

function importRequests(fetchSpy: ReturnType<typeof mockFetch>) {
  return fetchSpy.mock.calls
    .filter(([, init]) => init?.method === "POST")
    .map(([, init]) => JSON.parse(String(init?.body)) as { operationId: string; tasks: unknown[] });
}

describe("ImportOffer", () => {
  it("mostra quantidade e resumo sem chamar a API nem apagar antes do consentimento", async () => {
    window.localStorage.setItem(STORAGE_KEY, RAW);
    const fetchSpy = mockFetch(() => {
      throw new Error("Não deveria chamar a API.");
    });

    await renderOffer();

    expect(dialog()?.textContent).toContain("IMPORTAÇÃO OPCIONAL");
    expect(dialog()?.textContent).toContain("Encontramos tarefas antigas neste navegador");
    expect(dialog()?.textContent).toContain(
      "Existem 3 tarefas salvas localmente neste navegador, da versão anterior sem login. Importe para sua conta só se quiser.",
    );
    expect(dialog()?.textContent).toContain(
      "3 tarefas locais · Backlog (1) · Hoje (1) · Em andamento (0) · Concluído (1)",
    );
    expect(dialog()?.textContent).not.toContain("Revisar orçamento");
    expect(dialog()?.textContent).toContain("Importar para minha conta");
    expect(dialog()?.textContent).toContain("Agora não");
    expect(dialog()?.textContent).toContain(
      "Importar copia as tarefas para sua conta e remove a cópia local após o sucesso. “Agora não” mantém tudo como está.",
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(RAW);
  });

  it("Agora não suprime a oferta na sessão sem apagar e outra conta ainda recebe a oferta", async () => {
    window.localStorage.setItem(STORAGE_KEY, RAW);
    const fetchSpy = mockFetch(() => {
      throw new Error("Não deveria chamar a API.");
    });

    await renderOffer({ userId: "u1" });
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Agora não")?.click();
    });
    await flush();

    expect(dialog()).toBeNull();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(RAW);
    expect(fetchSpy).not.toHaveBeenCalled();

    await unmountOffer();
    await renderOffer({ userId: "u1" });
    expect(dialog()).toBeNull();

    await unmountOffer();
    await renderOffer({ userId: "u2" });
    expect(dialog()?.textContent).toContain("Existem 3 tarefas salvas localmente neste navegador");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(RAW);
  });

  it("importa com consentimento, persiste a operação antes do envio e só limpa após confirmação", async () => {
    window.localStorage.setItem(STORAGE_KEY, RAW);
    const pending = deferred<Response>();
    const onImported = vi.fn();
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks/import" && init?.method === "POST") {
        return pending.promise;
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderOffer({ userId: "u1", onImported });
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Importar para minha conta")?.click();
    });
    await flush(2);

    expect(dialog()?.textContent).toContain("Importando tarefas locais");
    expect(dialog()?.textContent).toContain("Não feche esta aba.");
    expect(dialog()?.querySelector("progress")).not.toBeNull();
    const busyButton = buttonByText(dialog() as HTMLElement, "Importando tarefas...");
    expect(busyButton?.disabled).toBe(true);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(RAW);
    const bodies = importRequests(fetchSpy);
    expect(bodies).toHaveLength(1);
    const firstBody = bodies[0];
    expect(firstBody?.operationId).toMatch(/^[\da-f-]{36}$/);
    expect(firstBody?.tasks).toEqual(TASKS);
    const stateBeforeResponse = JSON.parse(
      window.localStorage.getItem(IMPORT_STATE_KEY) ?? "{}",
    ) as { accounts?: Record<string, { operationId?: string; confirmed?: unknown }> };
    expect(stateBeforeResponse.accounts?.u1?.operationId).toBe(firstBody?.operationId);
    expect(stateBeforeResponse.accounts?.u1?.confirmed).toBeUndefined();
    expect(fetchSpy.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
    });

    await act(async () => {
      pending.resolve(jsonResponse({ imported: 3 }));
    });
    await flush();

    expect(dialog()?.textContent).toContain("3 tarefas importadas e sincronizadas com sua conta.");
    expect(dialog()?.textContent).toContain(
      "3 tarefas locais · Backlog (1) · Hoje (1) · Em andamento (0) · Concluído (1)",
    );
    expect(dialog()?.textContent).toContain("Ver meu quadro");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(IMPORT_STATE_KEY)).toBeNull();
    expect(onImported).toHaveBeenCalledTimes(1);

    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Ver meu quadro")?.click();
    });
    await flush();
    expect(dialog()).toBeNull();
  });

  it("em perda de resposta mostra erro sem apagar e reutiliza o mesmo operationId no retry após remontar", async () => {
    window.localStorage.setItem(STORAGE_KEY, RAW);
    let calls = 0;
    const fetchSpy = mockFetch((url, init) => {
      if (url !== "/api/tasks/import" || init?.method !== "POST") {
        throw new Error(`URL inesperada: ${url}`);
      }
      calls += 1;
      if (calls === 1) {
        return Promise.reject(new TypeError("offline"));
      }
      return jsonResponse({ imported: 3 });
    });

    await renderOffer({ userId: "u1" });
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Importar para minha conta")?.click();
    });
    await flush();

    expect(dialog()?.querySelector("[role='alert']")?.textContent).toContain(IMPORT_ERROR);
    expect(dialog()?.textContent).toContain(
      "As tarefas antigas continuam salvas neste navegador. Você pode tentar novamente ou continuar sem importar.",
    );
    expect(dialog()?.textContent).toContain("Tentar novamente");
    expect(dialog()?.textContent).toContain("Agora não");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(RAW);
    expect(importRequests(fetchSpy)).toHaveLength(1);

    await unmountOffer();
    await renderOffer({ userId: "u1" });
    expect(dialog()?.textContent).toContain("Encontramos tarefas antigas neste navegador");
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Importar para minha conta")?.click();
    });
    await flush();

    const bodies = importRequests(fetchSpy);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toEqual(bodies[0]);
    expect(dialog()?.textContent).toContain("3 tarefas importadas e sincronizadas com sua conta.");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("em falha do servidor mantém a cópia local e permite tentar novamente com o mesmo operationId", async () => {
    window.localStorage.setItem(STORAGE_KEY, RAW);
    let calls = 0;
    const fetchSpy = mockFetch((url, init) => {
      if (url !== "/api/tasks/import" || init?.method !== "POST") {
        throw new Error(`URL inesperada: ${url}`);
      }
      calls += 1;
      if (calls === 1) {
        return jsonResponse({ error: { code: "VALIDATION", message: "Dados inválidos." } }, 400);
      }
      return jsonResponse({ imported: 3 });
    });

    await renderOffer({ userId: "u1" });
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Importar para minha conta")?.click();
    });
    await flush();

    expect(dialog()?.querySelector("[role='alert']")?.textContent).toContain(IMPORT_ERROR);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(RAW);

    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Tentar novamente")?.click();
    });
    await flush();

    const bodies = importRequests(fetchSpy);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toEqual(bodies[0]);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("avisa quando a limpeza falha e não reenvia o lote confirmado ao remontar", async () => {
    window.localStorage.setItem(STORAGE_KEY, RAW);
    const originalRemove = window.localStorage.removeItem.bind(window.localStorage);
    vi.spyOn(window.localStorage, "removeItem").mockImplementation((key: string) => {
      if (key === STORAGE_KEY) {
        throw new DOMException("Bloqueado", "SecurityError");
      }
      originalRemove(key);
    });
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks/import" && init?.method === "POST") {
        return jsonResponse({ imported: 3 });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderOffer({ userId: "u1" });
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Importar para minha conta")?.click();
    });
    await flush();

    expect(dialog()?.textContent).toContain("3 tarefas importadas e sincronizadas com sua conta.");
    expect(dialog()?.querySelector("[role='alert']")?.textContent).toContain(CLEANUP_REMOVE_ERROR);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(RAW);
    expect(importRequests(fetchSpy)).toHaveLength(1);

    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Ver meu quadro")?.click();
    });
    await flush();
    expect(dialog()).toBeNull();

    await unmountOffer();
    await renderOffer({ userId: "u1" });
    expect(dialog()).toBeNull();

    window.sessionStorage.clear();
    await unmountOffer();
    await renderOffer({ userId: "u1" });
    expect(dialog()?.textContent).toContain("Importação já confirmada");
    expect(dialog()?.querySelector("[role='alert']")?.textContent).toContain(CLEANUP_REMOVE_ERROR);
    expect(dialog()?.textContent).not.toContain("Importar para minha conta");
    expect(buttonByText(dialog() as HTMLElement, "Ver meu quadro")).toBeDefined();
    expect(importRequests(fetchSpy)).toHaveLength(1);
  });

  it("em duas abas da mesma conta, a oferta antiga não reenvia o lote confirmado nem sobrescreve o recibo", async () => {
    window.localStorage.setItem(STORAGE_KEY, RAW);
    const originalRemove = window.localStorage.removeItem.bind(window.localStorage);
    vi.spyOn(window.localStorage, "removeItem").mockImplementation((key: string) => {
      if (key === STORAGE_KEY) {
        throw new DOMException("Bloqueado", "SecurityError");
      }
      originalRemove(key);
    });
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks/import" && init?.method === "POST") {
        return jsonResponse({ imported: 3 });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    const containerA = document.createElement("div");
    const containerB = document.createElement("div");
    document.body.append(containerA, containerB);
    const rootA = createRoot(containerA);
    const rootB = createRoot(containerB);
    try {
      await act(async () => {
        rootA.render(<ImportOffer userId="u1" />);
        rootB.render(<ImportOffer userId="u1" />);
      });
      await flush(2);
      const dialogA = containerA.querySelector<HTMLElement>("dialog");
      const dialogB = containerB.querySelector<HTMLElement>("dialog");
      expect(dialogA?.textContent).toContain("Importar para minha conta");
      expect(dialogB?.textContent).toContain("Importar para minha conta");

      await act(async () => {
        buttonByText(dialogA as HTMLElement, "Importar para minha conta")?.click();
      });
      await flush();
      expect(importRequests(fetchSpy)).toHaveLength(1);
      const firstBody = importRequests(fetchSpy)[0];
      const receiptAfterConfirm = window.localStorage.getItem(IMPORT_STATE_KEY);
      expect(receiptAfterConfirm).toContain('"confirmed":{"imported":3}');

      await act(async () => {
        buttonByText(dialogB as HTMLElement, "Importar para minha conta")?.click();
      });
      await flush();

      expect(dialogB?.textContent).toContain("Importação já confirmada");
      expect(dialogB?.querySelector("[role='alert']")?.textContent).toContain(CLEANUP_REMOVE_ERROR);
      expect(dialogB?.textContent).not.toContain("Importar para minha conta");
      expect(importRequests(fetchSpy)).toHaveLength(1);
      expect(importRequests(fetchSpy)[0]).toEqual(firstBody);
      expect(window.localStorage.getItem(IMPORT_STATE_KEY)).toBe(receiptAfterConfirm);
      expect(window.localStorage.getItem(STORAGE_KEY)).toBe(RAW);
    } finally {
      await act(async () => {
        rootA.unmount();
        rootB.unmount();
      });
      containerA.remove();
      containerB.remove();
    }
  });

  it("não remove a cópia local quando o conteúdo muda durante o envio e avisa a pessoa", async () => {
    window.localStorage.setItem(STORAGE_KEY, RAW);
    const changed = JSON.stringify({
      version: 1,
      tasks: [...TASKS, { id: "old-4", title: "Outra aba", column: "doing" }],
    });
    const pending = deferred<Response>();
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/tasks/import" && init?.method === "POST") {
        return pending.promise;
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderOffer({ userId: "u1" });
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Importar para minha conta")?.click();
    });
    await flush(2);
    expect(importRequests(fetchSpy)).toHaveLength(1);

    window.localStorage.setItem(STORAGE_KEY, changed);
    await act(async () => {
      pending.resolve(jsonResponse({ imported: 3 }));
    });
    await flush();

    expect(dialog()?.textContent).toContain("3 tarefas importadas e sincronizadas com sua conta.");
    expect(dialog()?.querySelector("[role='alert']")?.textContent).toContain(CLEANUP_CHANGED_ERROR);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(changed);
    expect(importRequests(fetchSpy)).toHaveLength(1);
  });

  it.each([
    ["JSON inválido", "{nao-e-json"],
    ["versão 2", JSON.stringify({ version: 2, tasks: TASKS })],
    ["campo extra", JSON.stringify({ version: 1, tasks: [{ ...TASKS[0], extra: true }] })],
    [
      "título vazio",
      JSON.stringify({ version: 1, tasks: [{ id: "a", title: " ", column: "backlog" }] }),
    ],
    [
      "IDs duplicados",
      JSON.stringify({
        version: 1,
        tasks: [
          { id: "a", title: "A", column: "backlog" },
          { id: "a", title: "B", column: "today" },
        ],
      }),
    ],
  ])("não abre oferta para lote inválido (%s) e preserva a chave", async (_label, raw) => {
    window.localStorage.setItem(STORAGE_KEY, raw);
    const fetchSpy = mockFetch(() => {
      throw new Error("Não deveria chamar a API.");
    });

    await renderOffer();

    expect(dialog()).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(raw);
  });

  it("não abre oferta para chave ausente ou lista vazia", async () => {
    const fetchSpy = mockFetch(() => {
      throw new Error("Não deveria chamar a API.");
    });

    await renderOffer();
    expect(dialog()).toBeNull();

    await unmountOffer();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, tasks: [] }));
    await renderOffer();
    expect(dialog()).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("em 401 avisa a sessão expirada e mantém a cópia local intacta", async () => {
    window.localStorage.setItem(STORAGE_KEY, RAW);
    const onSessionExpired = vi.fn();
    mockFetch((url, init) => {
      if (url === "/api/tasks/import" && init?.method === "POST") {
        return jsonResponse(
          { error: { code: "SESSION_REQUIRED", message: "Entre para continuar." } },
          401,
        );
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderOffer({ userId: "u1", onSessionExpired });
    await act(async () => {
      buttonByText(dialog() as HTMLElement, "Importar para minha conta")?.click();
    });
    await flush();

    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(RAW);
  });
});
