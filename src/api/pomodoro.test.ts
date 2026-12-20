import { describe, expect, it, vi } from "vitest";
import { getPomodoro, isPomodoroAction, sendPomodoroAction } from "./pomodoro";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const snapshot = {
  revision: "4",
  serverNow: "2026-12-20T12:00:00.000Z",
  timers: [
    {
      taskId: "t1",
      mode: "focus",
      state: "running",
      remainingMs: 900000,
      endsAt: "2026-12-20T12:15:00.000Z",
      focusCycles: 2,
    },
  ],
} as const;

describe("API do Pomodoro", () => {
  it("lê o snapshot autenticado da conta sem cache", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ ...snapshot, pausedTaskId: "t2" }));

    const result = await getPomodoro();

    expect(result).toEqual({
      ok: true,
      status: 200,
      data: { ...snapshot, pausedTaskId: "t2" },
    });
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("/api/pomodoro");
    expect(init).toMatchObject({
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
  });

  it("envia comando com operationId, taskId, revisão e ação", async () => {
    const movedTask = {
      id: "t1",
      title: "Foco movido",
      column: "doing",
      description: null,
      priority: null,
      label: null,
      focusCycles: 2,
    };
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ ...snapshot, pausedTaskId: "t2", task: movedTask }));

    const result = await sendPomodoroAction({
      operationId: "op-1",
      taskId: "t1",
      revision: "4",
      action: "startFocus",
    });

    expect(result).toEqual({
      ok: true,
      status: 200,
      data: { ...snapshot, pausedTaskId: "t2", task: movedTask },
    });
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("/api/pomodoro");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      operationId: "op-1",
      taskId: "t1",
      revision: "4",
      action: "startFocus",
    });
  });

  it("exige task atual (ou null) apenas em startFocus e valida id e formato", async () => {
    const task = {
      id: "t1",
      title: "Foco",
      column: "doing",
      description: null,
      priority: null,
      label: null,
      focusCycles: 0,
    };
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const send = (action: "startFocus" | "pause") =>
      sendPomodoroAction({ operationId: "op-1", taskId: "t1", revision: "4", action });

    fetchSpy.mockResolvedValueOnce(jsonResponse({ ...snapshot }));
    expect(await send("startFocus")).toMatchObject({ ok: false, code: "INVALID_RESPONSE" });

    fetchSpy.mockResolvedValueOnce(jsonResponse({ ...snapshot, task: null }));
    expect(await send("startFocus")).toMatchObject({ ok: true, data: { task: null } });

    fetchSpy.mockResolvedValueOnce(jsonResponse({ ...snapshot, task: { ...task, id: "t9" } }));
    expect(await send("startFocus")).toMatchObject({ ok: false, code: "INVALID_RESPONSE" });

    fetchSpy.mockResolvedValueOnce(
      jsonResponse({ ...snapshot, task: { ...task, column: "arquivo" } }),
    );
    expect(await send("startFocus")).toMatchObject({ ok: false, code: "INVALID_RESPONSE" });

    fetchSpy.mockResolvedValueOnce(jsonResponse({ ...snapshot, task }));
    expect(await send("pause")).toMatchObject({ ok: false, code: "INVALID_RESPONSE" });

    fetchSpy.mockResolvedValueOnce(jsonResponse({ ...snapshot, task }));
    expect(await getPomodoro()).toMatchObject({ ok: false, code: "INVALID_RESPONSE" });
  });

  it("rejeita snapshot com revisão, instante ou timer inválidos", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ ...snapshot, revision: "04" }));
    expect(await getPomodoro()).toMatchObject({ ok: false, code: "INVALID_RESPONSE" });

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ ...snapshot, serverNow: "agora" }),
    );
    expect(await getPomodoro()).toMatchObject({ ok: false, code: "INVALID_RESPONSE" });

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({
        ...snapshot,
        timers: [{ ...snapshot.timers[0], endsAt: null }],
      }),
    );
    expect(await getPomodoro()).toMatchObject({ ok: false, code: "INVALID_RESPONSE" });

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({
        ...snapshot,
        timers: [{ ...snapshot.timers[0], state: "paused", endsAt: null, remainingMs: 0 }],
      }),
    );
    expect(await getPomodoro()).toMatchObject({ ok: false, code: "INVALID_RESPONSE" });

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({
        ...snapshot,
        timers: [{ ...snapshot.timers[0], state: "paused", endsAt: null, remainingMs: 12_000 }],
      }),
    );
    expect(await getPomodoro()).toMatchObject({ ok: true });

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({
        ...snapshot,
        timers: [{ ...snapshot.timers[0], state: "finished", endsAt: null, remainingMs: 1 }],
      }),
    );
    expect(await getPomodoro()).toMatchObject({ ok: false, code: "INVALID_RESPONSE" });

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({
        ...snapshot,
        timers: [{ ...snapshot.timers[0], focusCycles: -1 }],
      }),
    );
    expect(await getPomodoro()).toMatchObject({ ok: false, code: "INVALID_RESPONSE" });
  });

  it("preserva os códigos de conflito e sessão do envelope existente", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse(
        { error: { code: "TIMER_STALE", message: "O timer mudou. Atualize para continuar." } },
        409,
      ),
    );
    expect(
      await sendPomodoroAction({
        operationId: "op-1",
        taskId: "t1",
        revision: "1",
        action: "pause",
      }),
    ).toMatchObject({ ok: false, status: 409, code: "TIMER_STALE", aborted: false });

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ error: { code: "SESSION_REQUIRED", message: "Entre para continuar." } }, 401),
    );
    expect(await getPomodoro()).toMatchObject({ ok: false, status: 401, code: "SESSION_REQUIRED" });
  });

  it("reconhece apenas as seis ações do contrato", () => {
    for (const action of ["startFocus", "startBreak", "pause", "resume", "reset", "complete"]) {
      expect(isPomodoroAction(action)).toBe(true);
    }
    expect(isPomodoroAction("startLongBreak")).toBe(false);
    expect(isPomodoroAction(null)).toBe(false);
  });
});
