import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { User } from "../../api/types";
import { STORAGE_KEY } from "../board/storage";
import { App } from "./App";
import { MESSAGES } from "./messages";
import { LOGOUT_PENDING_KEY } from "./sessionStorage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const user = { id: "u1", name: "Ana Souza", email: "ana@exemplo.com", theme: null } as const;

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

function sessionRequired(): Response {
  return jsonResponse(
    { error: { code: "SESSION_REQUIRED", message: "Entre para continuar." } },
    401,
  );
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
    try {
      return Promise.resolve(route(url, init));
    } catch (error) {
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        return Promise.resolve(jsonResponse({ tasks: [] }));
      }
      return Promise.reject(error);
    }
  });
}

async function renderApp() {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(<App />);
  });
}

async function flush(times = 4) {
  for (let index = 0; index < times; index += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

function buttonByText(scope: ParentNode, text: string): HTMLButtonElement | undefined {
  return [...scope.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === text,
  );
}

function boardReady(scope: ParentNode): HTMLElement | null {
  return scope.querySelector<HTMLElement>('[data-board-phase="ready"]');
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function trackBoardStorage() {
  const storage = window.localStorage;
  const originalGet = storage.getItem.bind(storage);
  const originalSet = storage.setItem.bind(storage);
  const originalRemove = storage.removeItem.bind(storage);
  const reads: string[] = [];
  const writes: string[] = [];
  vi.spyOn(storage, "getItem").mockImplementation((key: string) => {
    if (key === STORAGE_KEY) {
      reads.push(key);
    }
    return originalGet(key);
  });
  vi.spyOn(storage, "setItem").mockImplementation((key: string, value: string) => {
    if (key === STORAGE_KEY) {
      writes.push(value);
    }
    return originalSet(key, value);
  });
  vi.spyOn(storage, "removeItem").mockImplementation((key: string) => {
    if (key === STORAGE_KEY) {
      writes.push("");
    }
    return originalRemove(key);
  });
  return {
    reads,
    writes,
    raw: () => originalGet(STORAGE_KEY),
  };
}

const LEGACY_SEED = JSON.stringify({
  version: 1,
  tasks: [{ id: "old-1", title: "Tarefa antiga secreta", column: "backlog" }],
});

function expectNoLegacyTask(scope: ParentNode) {
  expect(scope.querySelector(".task-card")).toBeNull();
  expect(scope.textContent).not.toContain("Tarefa antiga secreta");
}

describe("App — sessão e telas de acesso", () => {
  it("mostra só a verificação enquanto carrega e depois monta o quadro da conta na API", async () => {
    const check = deferred<Response>();
    const fetchSpy = mockFetch((url) => {
      if (url === "/api/auth/session") {
        return check.promise;
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();

    expect(container?.textContent).toContain(MESSAGES.sessionLoading);
    expect(container?.textContent).toContain(MESSAGES.sessionLoadingText);
    expect(container?.textContent).toContain(MESSAGES.sessionLoadingNote);
    expect(container?.querySelectorAll(".board-column")).toHaveLength(0);
    expect(container?.querySelector("#auth-title")).toBeNull();
    expect(container?.textContent).not.toContain("Entrar");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("/api/auth/session");
    expect(init?.credentials).toBe("same-origin");

    await act(async () => {
      check.resolve(jsonResponse({ user }));
    });
    await flush();

    expect(boardReady(container as HTMLElement)).not.toBeNull();
    expect(container?.querySelectorAll(".board-column")).toHaveLength(4);
    expect(container?.textContent).toContain(
      "Seu quadro está vazio. Crie sua primeira tarefa acima para começar.",
    );
    expect(container?.querySelector(".account-name")?.textContent).toBe("Ana Souza");
    expect(container?.querySelector(".account-email")?.textContent).toBe("ana@exemplo.com");
    expect(container?.querySelector(".brand h1")?.textContent).toBe("Kanban Foco");
    expect(container?.querySelector(".brand-subtitle")).toBeNull();
    expect(container?.querySelector(".new-task-button")?.textContent).toBe("+ Nova tarefa");
    expect(container?.querySelector(".account-name")?.textContent).toBe("Ana Souza");
    expect(container?.querySelector(".account-email")?.textContent).toBe("ana@exemplo.com");
    expect(container?.querySelector(".account-trigger")?.getAttribute("aria-label")).toBe(
      "Conta de Ana Souza (ana@exemplo.com)",
    );
    expect(buttonByText(container as HTMLElement, "Sair")).toBeDefined();
    expect(container?.querySelector("#auth-title")).toBeNull();
    expect(fetchSpy.mock.calls.map(([input]) => String(input))).toContain("/api/tasks");
  });

  it("sem sessão abre Entrar e não mostra tarefas locais antigas nem colunas", async () => {
    window.localStorage.setItem(STORAGE_KEY, LEGACY_SEED);
    mockFetch((url) => {
      if (url === "/api/auth/session") {
        return sessionRequired();
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();

    expect(container?.querySelector("#auth-title")?.textContent).toBe("Entrar");
    expect(container?.querySelector(".board-column")).toBeNull();
    expect(container?.textContent).not.toContain("Tarefa antiga secreta");
    expect(container?.textContent).toContain("Ainda não tem conta?");
    expect(container?.textContent).toContain(MESSAGES.loginFooter);
    expect(window.localStorage.getItem(STORAGE_KEY)).toContain("Tarefa antiga secreta");
  });

  it("falha ao verificar a sessão mostra erro com Tentar novamente e recupera", async () => {
    let calls = 0;
    mockFetch((url) => {
      if (url === "/api/auth/session") {
        calls += 1;
        return calls === 1
          ? jsonResponse({ error: { code: "UNAVAILABLE", message: "Serviço indisponível." } }, 503)
          : jsonResponse({ user });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();

    expect(container?.textContent).toContain(MESSAGES.sessionCheckError);
    expect(container?.textContent).toContain(MESSAGES.serverError);
    expect(container?.querySelector("#auth-title")).toBeNull();
    expect(container?.querySelector(".board-column")).toBeNull();

    await act(async () => {
      buttonByText(container as HTMLElement, "Tentar novamente")?.click();
    });
    await flush();

    expect(calls).toBe(2);
    expect(container?.querySelector(".account-name")?.textContent).toBe("Ana Souza");
    expect(boardReady(container as HTMLElement)).not.toBeNull();
    expect(container?.querySelectorAll(".board-column")).toHaveLength(4);
  });

  it("Sair limpa o quadro na hora, marca a saída pendente antes do 204 e só então libera o login", async () => {
    const logoutDeferred = deferred<Response>();
    mockFetch((url, init) => {
      if (url === "/api/auth/session") {
        return jsonResponse({ user });
      }
      if (url === "/api/auth/logout" && init?.method === "POST") {
        return logoutDeferred.promise;
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();
    expect(boardReady(container as HTMLElement)).not.toBeNull();
    expect(container?.querySelector(".account-name")?.textContent).toBe("Ana Souza");

    await act(async () => {
      buttonByText(container as HTMLElement, "Sair")?.click();
    });

    expect(boardReady(container as HTMLElement)).toBeNull();
    expect(container?.querySelector(".board-column")).toBeNull();
    expect(container?.querySelector(".account-name")).toBeNull();
    expect(window.localStorage.getItem(LOGOUT_PENDING_KEY)).not.toBeNull();
    expect(container?.querySelector("#auth-title")?.textContent).toBe("Entrar");
    expect(container?.textContent).toContain(MESSAGES.loggingOut);
    expect(container?.querySelector<HTMLInputElement>("#login-email")?.disabled).toBe(true);
    expect(buttonByText(container as HTMLElement, "Entrar")?.disabled).toBe(true);

    await act(async () => {
      logoutDeferred.resolve(new Response(null, { status: 204 }));
    });
    await flush();

    expect(window.localStorage.getItem(LOGOUT_PENDING_KEY)).toBeNull();
    expect(container?.textContent).toContain(MESSAGES.logoutSuccess);
    expect(container?.querySelector<HTMLInputElement>("#login-email")?.disabled).toBe(false);
    expect(buttonByText(container as HTMLElement, "Entrar")?.disabled).toBe(false);
    expect(container?.querySelector("[role='alert']")).toBeNull();
  });

  it("falha ao sair mantém a tela limpa, a marca pendente e oferece Tentar novamente", async () => {
    let logoutCalls = 0;
    const retryDeferred = deferred<Response>();
    mockFetch((url) => {
      if (url === "/api/auth/session") {
        return jsonResponse({ user });
      }
      if (url === "/api/auth/logout") {
        logoutCalls += 1;
        return logoutCalls === 1
          ? jsonResponse({ error: { code: "UNAVAILABLE", message: "Serviço indisponível." } }, 503)
          : retryDeferred.promise;
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();
    await act(async () => {
      buttonByText(container as HTMLElement, "Sair")?.click();
    });
    await flush();

    expect(container?.querySelector(".board-column")).toBeNull();
    expect(container?.querySelector(".account-name")).toBeNull();
    expect(window.localStorage.getItem(LOGOUT_PENDING_KEY)).not.toBeNull();
    const alert = container?.querySelector<HTMLElement>("[role='alert']");
    expect(alert?.textContent).toContain(MESSAGES.logoutError);
    expect(container?.querySelector<HTMLInputElement>("#login-email")?.disabled).toBe(true);
    expect(container?.textContent).not.toContain(MESSAGES.logoutSuccess);

    await act(async () => {
      buttonByText(alert as HTMLElement, "Tentar novamente")?.click();
    });
    expect(container?.textContent).toContain(MESSAGES.loggingOut);
    expect(window.localStorage.getItem(LOGOUT_PENDING_KEY)).not.toBeNull();

    await act(async () => {
      retryDeferred.resolve(new Response(null, { status: 204 }));
    });
    await flush();

    expect(window.localStorage.getItem(LOGOUT_PENDING_KEY)).toBeNull();
    expect(container?.textContent).toContain(MESSAGES.logoutSuccess);
    expect(container?.querySelector<HTMLInputElement>("#login-email")?.disabled).toBe(false);
    expect(logoutCalls).toBe(2);
  });

  it("saída pendente no navegador impede restaurar sessão até o logout responder 204", async () => {
    window.localStorage.setItem(LOGOUT_PENDING_KEY, "1");
    const fetchSpy = mockFetch((url) => {
      if (url === "/api/auth/logout") {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Não deveria chamar ${url}`);
    });

    await renderApp();
    await flush();

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(container?.querySelector("#auth-title")?.textContent).toBe("Entrar");
    expect(container?.textContent).toContain(MESSAGES.logoutError);
    expect(container?.querySelector<HTMLInputElement>("#login-email")?.disabled).toBe(true);
    expect(container?.querySelector(".board-column")).toBeNull();

    await act(async () => {
      buttonByText(container as HTMLElement, "Tentar novamente")?.click();
    });
    await flush();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls.map(([input]) => String(input))).toEqual(["/api/auth/logout"]);
    expect(window.localStorage.getItem(LOGOUT_PENDING_KEY)).toBeNull();
    expect(container?.textContent).toContain(MESSAGES.logoutSuccess);
    expect(container?.querySelector<HTMLInputElement>("#login-email")?.disabled).toBe(false);
  });

  it("revalidar ao voltar à aba com 401 limpa os dados e volta para Entrar com aviso neutro", async () => {
    let sessionCalls = 0;
    mockFetch((url) => {
      if (url === "/api/auth/session") {
        sessionCalls += 1;
        return sessionCalls === 1 ? jsonResponse({ user }) : sessionRequired();
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();
    expect(boardReady(container as HTMLElement)).not.toBeNull();
    expect(container?.querySelector(".account-name")?.textContent).toBe("Ana Souza");

    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush();

    expect(sessionCalls).toBe(2);
    expect(boardReady(container as HTMLElement)).toBeNull();
    expect(container?.querySelector(".board-column")).toBeNull();
    expect(container?.querySelector(".account-name")).toBeNull();
    expect(container?.querySelector("#auth-title")?.textContent).toBe("Entrar");
    expect(container?.textContent).toContain(MESSAGES.sessionExpired);
  });

  it("falha de rede na revalidação não derruba a sessão visível", async () => {
    let sessionCalls = 0;
    mockFetch((url) => {
      if (url === "/api/auth/session") {
        sessionCalls += 1;
        return sessionCalls === 1
          ? jsonResponse({ user })
          : Promise.reject(new TypeError("offline"));
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush();

    expect(sessionCalls).toBe(2);
    expect(container?.querySelector(".account-name")?.textContent).toBe("Ana Souza");
    expect(boardReady(container as HTMLElement)).not.toBeNull();
    expect(container?.querySelectorAll(".board-column")).toHaveLength(4);
  });

  it("ignora resposta tardia de revalidação depois de clicar em Sair", async () => {
    const revalidation = deferred<Response>();
    const logoutDeferred = deferred<Response>();
    let sessionCalls = 0;
    mockFetch((url) => {
      if (url === "/api/auth/session") {
        sessionCalls += 1;
        return sessionCalls === 1 ? jsonResponse({ user }) : revalidation.promise;
      }
      if (url === "/api/auth/logout") {
        return logoutDeferred.promise;
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(sessionCalls).toBe(2);
    expect(container?.querySelector(".account-name")?.textContent).toBe("Ana Souza");
    expect(boardReady(container as HTMLElement)).not.toBeNull();

    await act(async () => {
      buttonByText(container as HTMLElement, "Sair")?.click();
    });
    expect(boardReady(container as HTMLElement)).toBeNull();
    expect(container?.querySelector(".board-column")).toBeNull();
    expect(window.localStorage.getItem(LOGOUT_PENDING_KEY)).not.toBeNull();

    await act(async () => {
      revalidation.resolve(jsonResponse({ user }));
    });
    await flush();

    expect(boardReady(container as HTMLElement)).toBeNull();
    expect(container?.querySelector(".board-column")).toBeNull();
    expect(container?.querySelector(".account-name")).toBeNull();
    expect(window.localStorage.getItem(LOGOUT_PENDING_KEY)).not.toBeNull();
    expect(container?.textContent).not.toContain(MESSAGES.logoutSuccess);

    await act(async () => {
      logoutDeferred.resolve(new Response(null, { status: 204 }));
    });
    await flush();
    expect(container?.textContent).toContain(MESSAGES.logoutSuccess);
  });

  it("aviso de outra aba limpa o quadro na hora e a conclusão da saída libera o login", async () => {
    mockFetch((url) => {
      if (url === "/api/auth/session") {
        return jsonResponse({ user });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();
    expect(boardReady(container as HTMLElement)).not.toBeNull();
    expect(container?.querySelector(".account-name")?.textContent).toBe("Ana Souza");

    await act(async () => {
      window.localStorage.setItem(LOGOUT_PENDING_KEY, "1");
      window.dispatchEvent(new StorageEvent("storage", { key: LOGOUT_PENDING_KEY, newValue: "1" }));
    });

    expect(boardReady(container as HTMLElement)).toBeNull();
    expect(container?.querySelector(".board-column")).toBeNull();
    expect(container?.querySelector("#auth-title")?.textContent).toBe("Entrar");
    expect(window.localStorage.getItem(LOGOUT_PENDING_KEY)).not.toBeNull();
    expect(container?.querySelector<HTMLInputElement>("#login-email")?.disabled).toBe(true);

    await act(async () => {
      window.localStorage.removeItem(LOGOUT_PENDING_KEY);
      window.dispatchEvent(
        new StorageEvent("storage", { key: LOGOUT_PENDING_KEY, newValue: null }),
      );
    });

    expect(container?.textContent).toContain(MESSAGES.logoutSuccess);
    expect(container?.querySelector<HTMLInputElement>("#login-email")?.disabled).toBe(false);
  });

  it("quadro autenticado oferece importação sem exibir nem alterar tarefas locais antes do consentimento", async () => {
    window.localStorage.setItem(STORAGE_KEY, LEGACY_SEED);
    const storage = trackBoardStorage();
    mockFetch((url) => {
      if (url === "/api/auth/session") {
        return jsonResponse({ user });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();

    expect(boardReady(container as HTMLElement)).not.toBeNull();
    expect(container?.querySelector(".account-name")?.textContent).toBe("Ana Souza");
    const dialog = container?.querySelector<HTMLElement>("dialog");
    expect(dialog?.textContent).toContain("Encontramos tarefas antigas neste navegador");
    expect(dialog?.textContent).toContain(
      "Existe 1 tarefa salva localmente neste navegador, da versão anterior sem login.",
    );
    expect(dialog?.textContent).toContain(
      "1 tarefa local · Backlog (1) · Hoje (0) · Em andamento (0) · Concluído (0)",
    );
    expectNoLegacyTask(container as HTMLElement);
    expect(storage.reads.length).toBeGreaterThan(0);
    expect(storage.writes).toEqual([]);
    expect(storage.raw()).toBe(LEGACY_SEED);

    await act(async () => {
      buttonByText(dialog as HTMLElement, "Agora não")?.click();
    });
    await flush();
    expect(container?.querySelector("dialog")).toBeNull();
    expect(boardReady(container as HTMLElement)).not.toBeNull();
    expectNoLegacyTask(container as HTMLElement);

    const readsAfterDecline = storage.reads.length;
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush();

    expect(boardReady(container as HTMLElement)).not.toBeNull();
    expect(container?.querySelector("dialog")).toBeNull();
    expectNoLegacyTask(container as HTMLElement);
    expect(storage.reads.length).toBe(readsAfterDecline);
    expect(storage.writes).toEqual([]);
    expect(storage.raw()).toBe(LEGACY_SEED);
  });

  it("troca A → sair → B exibe o quadro da conta atual sem vazar dados nem alterar o quadro local", async () => {
    const bruno = {
      id: "u2",
      name: "Bruno Lima",
      email: "bruno@exemplo.com",
      theme: null,
    } as const;
    window.localStorage.setItem(STORAGE_KEY, LEGACY_SEED);
    const storage = trackBoardStorage();
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/auth/session") {
        return jsonResponse({ user });
      }
      if (url === "/api/auth/logout" && init?.method === "POST") {
        return new Response(null, { status: 204 });
      }
      if (url === "/api/auth/login" && init?.method === "POST") {
        return jsonResponse({ user: bruno });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();

    expect(container?.querySelector(".account-name")?.textContent).toBe("Ana Souza");
    expectNoLegacyTask(container as HTMLElement);
    expect(boardReady(container as HTMLElement)).not.toBeNull();
    const anaDialog = container?.querySelector<HTMLElement>("dialog");
    expect(anaDialog?.textContent).toContain("Existe 1 tarefa salva localmente neste navegador");
    await act(async () => {
      buttonByText(anaDialog as HTMLElement, "Agora não")?.click();
    });
    await flush();
    expect(container?.querySelector("dialog")).toBeNull();

    await act(async () => {
      buttonByText(container as HTMLElement, "Sair")?.click();
    });
    await flush();

    expect(container?.querySelector(".account-name")).toBeNull();
    expect(container?.querySelector("#auth-title")?.textContent).toBe("Entrar");
    expect(container?.textContent).toContain(MESSAGES.logoutSuccess);
    expectNoLegacyTask(container as HTMLElement);

    const emailInput = container?.querySelector<HTMLInputElement>("#login-email");
    const passwordInput = container?.querySelector<HTMLInputElement>("#login-password");
    expect(emailInput).not.toBeNull();
    expect(passwordInput).not.toBeNull();
    await act(async () => {
      if (emailInput) {
        setInputValue(emailInput, "bruno@exemplo.com");
      }
      if (passwordInput) {
        setInputValue(passwordInput, "uma senha bem longa");
      }
    });
    await act(async () => {
      buttonByText(container as HTMLElement, "Entrar")?.click();
    });
    await flush();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 650));
    });
    await flush();

    expect(container?.querySelector(".account-name")?.textContent).toBe("Bruno Lima");
    expect(container?.querySelector(".account-email")?.textContent).toBe("bruno@exemplo.com");
    expect(container?.textContent).not.toContain("Ana Souza");
    expect(container?.textContent).not.toContain("ana@exemplo.com");
    expect(boardReady(container as HTMLElement)).not.toBeNull();
    expectNoLegacyTask(container as HTMLElement);
    const brunoDialog = container?.querySelector<HTMLElement>("dialog");
    expect(brunoDialog?.textContent).toContain("Existe 1 tarefa salva localmente neste navegador");
    await act(async () => {
      buttonByText(brunoDialog as HTMLElement, "Agora não")?.click();
    });
    await flush();
    expect(container?.querySelector("dialog")).toBeNull();
    expect(storage.reads.length).toBeGreaterThan(0);
    expect(storage.writes).toEqual([]);
    expect(storage.raw()).toBe(LEGACY_SEED);
    expect(fetchSpy.mock.calls.some(([input]) => String(input) === "/api/board")).toBe(false);
  });
});

describe("App — tema claro/escuro por conta", () => {
  const originalMatchMedia = window.matchMedia;

  function setSystemTheme(theme: "light" | "dark") {
    const matches = theme === "dark";
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-color-scheme: dark)" ? matches : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  }

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    vi.unstubAllGlobals();
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.style.colorScheme = "";
  });

  function themeToggle(): HTMLButtonElement {
    const button = [...(container?.querySelectorAll("button") ?? [])].find((item) =>
      item.getAttribute("aria-label")?.startsWith("Tema:"),
    );
    if (!button) {
      throw new Error("Alternador de tema não encontrado.");
    }
    return button;
  }

  it("usa prefers-color-scheme como fallback e permite prévia antes do login sem armazenar localmente", async () => {
    setSystemTheme("dark");
    mockFetch((url) => {
      if (url === "/api/auth/session") {
        return sessionRequired();
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();

    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(themeToggle().getAttribute("aria-label")).toBe("Tema: Escuro. Alternar para Claro");

    await act(async () => {
      themeToggle().click();
    });
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(themeToggle().getAttribute("aria-label")).toBe("Tema: Claro. Alternar para Escuro");
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);

    await act(async () => {
      themeToggle().click();
    });
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("aplica o tema da conta, faz uma escrita por vez, confirma no estado e persiste na sessão", async () => {
    setSystemTheme("light");
    let currentUser: User = { ...user, theme: "light" };
    const put = deferred<Response>();
    let putCalls = 0;
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/auth/session") {
        return jsonResponse({ user: currentUser });
      }
      if (url === "/api/me/theme" && init?.method === "PUT") {
        putCalls += 1;
        return put.promise;
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();
    expect(document.documentElement.dataset.theme).toBe("light");

    await act(async () => {
      themeToggle().click();
    });
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(themeToggle().disabled).toBe(true);
    expect(themeToggle().getAttribute("aria-busy")).toBe("true");

    await act(async () => {
      themeToggle().click();
    });
    expect(putCalls).toBe(1);
    const themeCall = fetchSpy.mock.calls.find(([url]) => url === "/api/me/theme");
    expect(themeCall?.[1]).toMatchObject({
      method: "PUT",
      body: JSON.stringify({ theme: "dark" }),
    });

    currentUser = { ...user, theme: "dark" };
    await act(async () => {
      put.resolve(jsonResponse({ theme: "dark" }));
    });
    await flush();

    expect(themeToggle().disabled).toBe(false);
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(themeToggle().getAttribute("aria-label")).toBe("Tema: Escuro. Alternar para Claro");

    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(container?.querySelector(".account-name")?.textContent).toBe("Ana Souza");
  });

  it("em falha restaura o tema confirmado, anuncia e permite repetir", async () => {
    setSystemTheme("light");
    let fail = true;
    const fetchSpy = mockFetch((url, init) => {
      if (url === "/api/auth/session") {
        return jsonResponse({ user: { ...user, theme: "light" } });
      }
      if (url === "/api/me/theme" && init?.method === "PUT") {
        if (fail) {
          return jsonResponse({ error: { code: "UNAVAILABLE", message: "Indisponível." } }, 503);
        }
        return jsonResponse({ theme: "dark" });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();
    expect(document.documentElement.dataset.theme).toBe("light");

    await act(async () => {
      themeToggle().click();
    });
    await flush();

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(container?.querySelector("[role='alert']")?.textContent).toContain(
      MESSAGES.themeSaveError,
    );
    expect(buttonByText(container as HTMLElement, "Tentar novamente")).toBeDefined();

    fail = false;
    await act(async () => {
      buttonByText(container as HTMLElement, "Tentar novamente")?.click();
    });
    await flush();

    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(container?.querySelector("[role='alert']")).toBeNull();
    expect(
      fetchSpy.mock.calls.filter(
        ([url, init]) => url === "/api/me/theme" && init?.method === "PUT",
      ),
    ).toHaveLength(2);
  });

  it("401 ao salvar tema encerra a sessão e remove a sobrescrita", async () => {
    setSystemTheme("light");
    mockFetch((url, init) => {
      if (url === "/api/auth/session") {
        return jsonResponse({ user: { ...user, theme: "dark" } });
      }
      if (url === "/api/me/theme" && init?.method === "PUT") {
        return sessionRequired();
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();
    expect(document.documentElement.dataset.theme).toBe("dark");

    await act(async () => {
      themeToggle().click();
    });
    await flush();

    expect(container?.querySelector("#auth-title")?.textContent).toBe("Entrar");
    expect(container?.textContent).toContain(MESSAGES.sessionExpired);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.style.colorScheme).toBe("light");
  });

  it("ao sair remove a sobrescrita da conta e volta ao fallback do sistema", async () => {
    setSystemTheme("light");
    mockFetch((url, init) => {
      if (url === "/api/auth/session") {
        return jsonResponse({ user: { ...user, theme: "dark" } });
      }
      if (url === "/api/auth/logout" && init?.method === "POST") {
        return new Response(null, { status: 204 });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();
    expect(document.documentElement.dataset.theme).toBe("dark");

    await act(async () => {
      buttonByText(container as HTMLElement, "Sair")?.click();
    });
    await flush();

    expect(container?.querySelector("#auth-title")?.textContent).toBe("Entrar");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(themeToggle().getAttribute("aria-label")).toBe("Tema: Claro. Alternar para Escuro");
  });

  it.each([
    ["erro", 503, { error: { code: "UNAVAILABLE", message: "Indisponível." } }],
    ["sucesso", 200, { theme: "dark" }],
  ])(
    "revalidação A→B sem broadcast ignora PUT atrasado com %s e não herda prévia, erro ou retry",
    async (_label, status, body) => {
      setSystemTheme("light");
      vi.stubGlobal("BroadcastChannel", undefined);
      let sessionUser: User = { ...user, theme: "light" };
      let putCalls = 0;
      let pending: ReturnType<typeof deferred<Response>> | null = null;
      mockFetch((url, init) => {
        if (url === "/api/auth/session") {
          return jsonResponse({ user: sessionUser });
        }
        if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
          return jsonResponse({ tasks: [] });
        }
        if (url === "/api/me/theme" && init?.method === "PUT") {
          putCalls += 1;
          if (putCalls === 1) {
            return jsonResponse({ error: { code: "UNAVAILABLE", message: "Indisponível." } }, 503);
          }
          pending = deferred<Response>();
          return pending.promise;
        }
        throw new Error(`URL inesperada: ${url}`);
      });

      await renderApp();
      await flush();
      expect(document.documentElement.dataset.theme).toBe("light");

      // Cria erro anterior + retry visível para a conta A.
      await act(async () => {
        themeToggle().click();
      });
      await flush();
      expect(container?.querySelector("[role='alert']")?.textContent).toContain(
        MESSAGES.themeSaveError,
      );
      expect(buttonByText(container as HTMLElement, "Tentar novamente")).toBeDefined();

      // Retry inicia PUT atrasado de A com prévia escura e mantém erro limpo.
      await act(async () => {
        buttonByText(container as HTMLElement, "Tentar novamente")?.click();
      });
      expect(document.documentElement.dataset.theme).toBe("dark");
      expect(themeToggle().disabled).toBe(true);
      expect(pending).not.toBeNull();

      // Sem BroadcastChannel: foco revalida a sessão e recebe a conta B (tema claro).
      sessionUser = {
        id: "u2",
        name: "Bruno Lima",
        email: "bruno@exemplo.com",
        theme: "light",
      };
      await act(async () => {
        window.dispatchEvent(new Event("focus"));
      });
      await flush(6);

      expect(container?.querySelector(".account-name")?.textContent).toBe("Bruno Lima");
      expect(container?.querySelector(".account-email")?.textContent).toBe("bruno@exemplo.com");
      expect(document.documentElement.dataset.theme).toBe("light");
      expect(document.documentElement.style.colorScheme).toBe("light");
      expect(themeToggle().disabled).toBe(false);
      expect(themeToggle().getAttribute("aria-busy")).toBeNull();
      expect(themeToggle().getAttribute("aria-label")).toBe("Tema: Claro. Alternar para Escuro");
      expect(container?.querySelector("[role='alert']")).toBeNull();
      expect(buttonByText(container as HTMLElement, "Tentar novamente")).toBeUndefined();

      // Resposta atrasada de A não pode aplicar tema, erro nem retry sobre B.
      await act(async () => {
        pending?.resolve(jsonResponse(body, status));
      });
      await flush(6);

      expect(document.documentElement.dataset.theme).toBe("light");
      expect(themeToggle().getAttribute("aria-label")).toBe("Tema: Claro. Alternar para Escuro");
      expect(themeToggle().disabled).toBe(false);
      expect(container?.querySelector("[role='alert']")).toBeNull();
      expect(container?.querySelector(".theme-error")).toBeNull();
      expect(buttonByText(container as HTMLElement, "Tentar novamente")).toBeUndefined();
      expect(container?.querySelector(".account-name")?.textContent).toBe("Bruno Lima");
      expect(putCalls).toBe(2);
    },
  );

  it("logout pendente detectado na revalidação invalida geração, limpa tema e ignora PUT atrasado", async () => {
    setSystemTheme("light");
    vi.stubGlobal("BroadcastChannel", undefined);
    let pending: ReturnType<typeof deferred<Response>> | null = null;
    mockFetch((url, init) => {
      if (url === "/api/auth/session") {
        return jsonResponse({ user: { ...user, theme: "light" } });
      }
      if (url === "/api/tasks" && (init?.method ?? "GET") === "GET") {
        return jsonResponse({ tasks: [] });
      }
      if (url === "/api/me/theme" && init?.method === "PUT") {
        pending = deferred<Response>();
        return pending.promise;
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();

    await act(async () => {
      themeToggle().click();
    });
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(pending).not.toBeNull();

    window.localStorage.setItem(LOGOUT_PENDING_KEY, "1");
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush(6);

    expect(container?.querySelector("#auth-title")?.textContent).toBe("Entrar");
    expect(container?.textContent).toContain(MESSAGES.logoutError);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(themeToggle().disabled).toBe(false);

    await act(async () => {
      pending?.resolve(jsonResponse({ theme: "dark" }));
    });
    await flush(6);

    expect(container?.querySelector("#auth-title")?.textContent).toBe("Entrar");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(container?.querySelector(".theme-error")).toBeNull();
    expect(container?.querySelector(".account-name")).toBeNull();
  });
});

describe("App — cabeçalho compacto e identidade expansível", () => {
  it("abre a identidade em popover acessível e fecha com Esc devolvendo o foco", async () => {
    mockFetch((url) => {
      if (url === "/api/auth/session") {
        return jsonResponse({ user });
      }
      if (url === "/api/tasks") {
        return jsonResponse({ tasks: [] });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await renderApp();
    await flush();

    expect(container?.querySelector(".brand h1")?.textContent).toBe("Kanban Foco");
    expect(container?.querySelector(".brand-subtitle")).toBeNull();
    expect(container?.querySelector(".new-task-button")?.textContent).toBe("+ Nova tarefa");
    const trigger = container?.querySelector<HTMLButtonElement>(".account-trigger");
    const popover = container?.querySelector<HTMLElement>(".account-popover");
    expect(trigger?.getAttribute("aria-label")).toBe("Conta de Ana Souza (ana@exemplo.com)");
    expect(trigger?.getAttribute("aria-expanded")).toBe("false");
    expect(popover?.hidden).toBe(true);
    expect(popover?.querySelector(".account-name")?.textContent).toBe("Ana Souza");
    expect(popover?.querySelector(".account-email")?.textContent).toBe("ana@exemplo.com");

    await act(async () => {
      trigger?.click();
    });
    expect(trigger?.getAttribute("aria-expanded")).toBe("true");
    expect(popover?.hidden).toBe(false);

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(trigger?.getAttribute("aria-expanded")).toBe("false");
    expect(popover?.hidden).toBe(true);
    expect(document.activeElement).toBe(trigger);

    await act(async () => {
      trigger?.click();
    });
    await act(async () => {
      document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    });
    expect(popover?.hidden).toBe(true);
  });
});
