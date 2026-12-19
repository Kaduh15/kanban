import { afterEach, describe, expect, it, vi } from "vitest";
import { getSession, login, logout, register } from "./auth";

const user = { id: "u1", name: "Ana Souza", email: "ana@exemplo.com", theme: null };

function jsonResponse(body: unknown, status = 200) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("API de autenticação", () => {
  it("login envia POST JSON com credenciais same-origin e devolve o usuário", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ user }, 200));

    const result = await login({ email: "ana@exemplo.com", password: "senha longa de teste" });

    expect(result).toEqual({ ok: true, status: 200, data: { user } });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("/api/auth/login");
    expect(init).toMatchObject({
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      email: "ana@exemplo.com",
      password: "senha longa de teste",
    });
  });

  it("register envia nome, e-mail e senha e aceita 201", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ user }, 201));

    const result = await register({
      name: "Ana Souza",
      email: "ana@exemplo.com",
      password: "uma senha bem longa",
    });

    expect(result.ok).toBe(true);
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("/api/auth/register");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      name: "Ana Souza",
      email: "ana@exemplo.com",
      password: "uma senha bem longa",
    });
  });

  it("getSession usa GET sem corpo e transforma 401 em falha tipada", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        jsonResponse(
          { error: { code: "SESSION_REQUIRED", message: "Entre para continuar." } },
          401,
        ),
      );

    const result = await getSession();

    expect(result).toMatchObject({
      ok: false,
      status: 401,
      code: "SESSION_REQUIRED",
      networkError: false,
      aborted: false,
    });
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("/api/auth/session");
    expect(init?.method).toBe("GET");
    expect(init?.body).toBeUndefined();
  });

  it("logout envia POST com objeto vazio e aceita 204 sem corpo", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 204 }));

    const result = await logout();

    expect(result).toEqual({ ok: true, status: 204, data: undefined });
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("/api/auth/logout");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe("{}");
  });

  it("devolve erro de rede quando o fetch falha", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));

    const result = await getSession();

    expect(result).toMatchObject({
      ok: false,
      status: null,
      code: "NETWORK_ERROR",
      networkError: true,
      aborted: false,
    });
  });

  it("ignora resposta 200 que não seja JSON ou não tenha usuário válido", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("<!doctype html>", { status: 200 }),
    );
    const html = await getSession();
    expect(html).toMatchObject({ ok: false, code: "INVALID_RESPONSE", status: 200 });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(jsonResponse({ user: { id: 1 } }));
    const malformed = await getSession();
    expect(malformed).toMatchObject({ ok: false, code: "INVALID_RESPONSE", status: 200 });
  });

  it("marca requisição abortada sem tratá-la como erro de rede", async () => {
    const controller = new AbortController();
    controller.abort();
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new DOMException("Aborted", "AbortError"));

    const result = await login({ email: "ana@exemplo.com", password: "x" }, controller.signal);

    expect(result).toMatchObject({
      ok: false,
      code: "ABORTED",
      aborted: true,
      networkError: false,
    });
  });
});
