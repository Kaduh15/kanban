import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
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
    return Promise.resolve(route(url, init));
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

function authenticatedState(scope: ParentNode): HTMLElement | null {
  return scope.querySelector<HTMLElement>("[data-authenticated-state]");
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
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(function getItem(key: string) {
    if (key === STORAGE_KEY) {
      reads.push(key);
    }
    return originalGet(key);
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function setItem(
    key: string,
    value: string,
  ) {
    if (key === STORAGE_KEY) {
      writes.push(value);
    }
    return originalSet(key, value);
  });
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(function removeItem(key: string) {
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

function expectNoLegacyBoard(scope: ParentNode) {
  expect(scope.querySelector(".board-column, .board-columns")).toBeNull();
  expect(scope.querySelector(".task-card, .task-form")).toBeNull();
  expect(scope.textContent).not.toContain("Tarefa antiga secreta");
  expect(scope.textContent).not.toContain("Criar tarefa");
}

describe("App — sessão e telas de acesso", () => {
  it("mostra só a verificação enquanto carrega e depois abre o estado autenticado neutro sem quadro legado", async () => {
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

    expect(container?.querySelectorAll(".board-column")).toHaveLength(0);
    expect(authenticatedState(container as HTMLElement)?.textContent).toContain(
      MESSAGES.authenticatedTitle,
    );
    expect(container?.textContent).toContain(MESSAGES.authenticatedText);
    expect(container?.querySelector(".account-name")?.textContent).toBe("Ana Souza");
    expect(container?.querySelector(".account-email")?.textContent).toBe("ana@exemplo.com");
    expect(container?.querySelector(".brand-subtitle")?.textContent).toBe("Seu quadro pessoal");
    expect(container?.textContent).not.toContain("sincronizado");
    expect(buttonByText(container as HTMLElement, "Sair")).toBeDefined();
    expect(container?.querySelector("#auth-title")).toBeNull();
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
    expect(authenticatedState(container as HTMLElement)).not.toBeNull();
    expect(container?.querySelectorAll(".board-column")).toHaveLength(0);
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
    expect(authenticatedState(container as HTMLElement)).not.toBeNull();
    expect(container?.querySelector(".account-name")?.textContent).toBe("Ana Souza");

    await act(async () => {
      buttonByText(container as HTMLElement, "Sair")?.click();
    });

    expect(authenticatedState(container as HTMLElement)).toBeNull();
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
    expect(authenticatedState(container as HTMLElement)).not.toBeNull();
    expect(container?.querySelector(".account-name")?.textContent).toBe("Ana Souza");

    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush();

    expect(sessionCalls).toBe(2);
    expect(authenticatedState(container as HTMLElement)).toBeNull();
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
    expect(authenticatedState(container as HTMLElement)).not.toBeNull();
    expect(container?.querySelectorAll(".board-column")).toHaveLength(0);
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
    expect(authenticatedState(container as HTMLElement)).not.toBeNull();

    await act(async () => {
      buttonByText(container as HTMLElement, "Sair")?.click();
    });
    expect(authenticatedState(container as HTMLElement)).toBeNull();
    expect(container?.querySelector(".board-column")).toBeNull();
    expect(window.localStorage.getItem(LOGOUT_PENDING_KEY)).not.toBeNull();

    await act(async () => {
      revalidation.resolve(jsonResponse({ user }));
    });
    await flush();

    expect(authenticatedState(container as HTMLElement)).toBeNull();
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
    expect(authenticatedState(container as HTMLElement)).not.toBeNull();
    expect(container?.querySelector(".account-name")?.textContent).toBe("Ana Souza");

    await act(async () => {
      window.localStorage.setItem(LOGOUT_PENDING_KEY, "1");
      window.dispatchEvent(new StorageEvent("storage", { key: LOGOUT_PENDING_KEY, newValue: "1" }));
    });

    expect(authenticatedState(container as HTMLElement)).toBeNull();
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

  it("sessão autenticada não lê, não exibe nem altera tarefas locais antigas", async () => {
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

    expect(authenticatedState(container as HTMLElement)).not.toBeNull();
    expect(container?.querySelector(".account-name")?.textContent).toBe("Ana Souza");
    expectNoLegacyBoard(container as HTMLElement);
    expect(storage.reads).toEqual([]);
    expect(storage.writes).toEqual([]);
    expect(storage.raw()).toBe(LEGACY_SEED);

    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush();

    expect(authenticatedState(container as HTMLElement)).not.toBeNull();
    expectNoLegacyBoard(container as HTMLElement);
    expect(storage.reads).toEqual([]);
    expect(storage.writes).toEqual([]);
    expect(storage.raw()).toBe(LEGACY_SEED);
  });

  it("troca A → sair → B não exibe dados da conta anterior nem altera o quadro local", async () => {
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
    expectNoLegacyBoard(container as HTMLElement);
    expect(authenticatedState(container as HTMLElement)).not.toBeNull();

    await act(async () => {
      buttonByText(container as HTMLElement, "Sair")?.click();
    });
    await flush();

    expect(container?.querySelector(".account-name")).toBeNull();
    expect(container?.querySelector("#auth-title")?.textContent).toBe("Entrar");
    expect(container?.textContent).toContain(MESSAGES.logoutSuccess);
    expectNoLegacyBoard(container as HTMLElement);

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
    expect(authenticatedState(container as HTMLElement)).not.toBeNull();
    expectNoLegacyBoard(container as HTMLElement);
    expect(storage.reads).toEqual([]);
    expect(storage.writes).toEqual([]);
    expect(storage.raw()).toBe(LEGACY_SEED);
    expect(fetchSpy.mock.calls.some(([input]) => String(input) === "/api/board")).toBe(false);
  });
});
