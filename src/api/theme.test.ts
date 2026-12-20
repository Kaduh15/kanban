import { afterEach, describe, expect, it, vi } from "vitest";
import { saveTheme } from "./theme";

afterEach(() => {
  vi.restoreAllMocks();
});

function mockFetch(body: unknown, status = 200) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

describe("saveTheme", () => {
  it("envia PUT /api/me/theme com payload exato e valida a resposta", async () => {
    const spy = mockFetch({ theme: "dark" });
    const result = await saveTheme("dark");
    expect(result).toEqual({ ok: true, status: 200, data: { theme: "dark" } });
    const [url, init] = spy.mock.calls[0] ?? [];
    expect(url).toBe("/api/me/theme");
    expect(init).toMatchObject({
      method: "PUT",
      body: JSON.stringify({ theme: "dark" }),
      credentials: "same-origin",
      cache: "no-store",
    });
  });

  it("rejeita resposta inválida", async () => {
    mockFetch({ theme: "blue" });
    const result = await saveTheme("light");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("INVALID_RESPONSE");
    }
  });

  it("propaga erros do contrato", async () => {
    mockFetch({ error: { code: "SESSION_REQUIRED", message: "Entre para continuar." } }, 401);
    const result = await saveTheme("light");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(401);
      expect(result.code).toBe("SESSION_REQUIRED");
    }
  });
});
