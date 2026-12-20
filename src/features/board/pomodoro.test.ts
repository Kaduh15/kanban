import { describe, expect, it } from "vitest";
import type { PomodoroTimer } from "../../api/pomodoro";
import {
  BREAK_DURATION_MS,
  cardTimerPresentation,
  describeHiddenTimer,
  durationFor,
  FOCUS_DURATION_MS,
  finishAlertMessage,
  formatClock,
  formatCycles,
  modeLabel,
  remainingMsFor,
  timerControls,
} from "./pomodoro";

function timer(overrides: Partial<PomodoroTimer> = {}): PomodoroTimer {
  return {
    taskId: "t1",
    mode: "focus",
    state: "running",
    remainingMs: 900_000,
    endsAt: "2026-12-20T12:15:00.000Z",
    focusCycles: 0,
    ...overrides,
  };
}

describe("helpers do Pomodoro", () => {
  it("usa 25 minutos para foco e 5 minutos para pausa curta", () => {
    expect(durationFor("focus")).toBe(1_500_000);
    expect(durationFor("break")).toBe(300_000);
    expect(FOCUS_DURATION_MS).toBe(25 * 60 * 1000);
    expect(BREAK_DURATION_MS).toBe(5 * 60 * 1000);
    expect(modeLabel("focus")).toBe("Foco");
    expect(modeLabel("break")).toBe("Pausa curta");
  });

  it("formata relógio em mm:ss sem passar de zero", () => {
    expect(formatClock(1_500_000)).toBe("25:00");
    expect(formatClock(1_499_000)).toBe("24:59");
    expect(formatClock(300_000)).toBe("05:00");
    expect(formatClock(61_000)).toBe("01:01");
    expect(formatClock(1)).toBe("00:01");
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(-500)).toBe("00:00");
  });

  it("formata ciclos no singular e no plural", () => {
    expect(formatCycles(0)).toBe("0 ciclos");
    expect(formatCycles(1)).toBe("1 ciclo");
    expect(formatCycles(2)).toBe("2 ciclos");
  });

  it("calcula a contagem local pelo prazo corrigido por serverNow e relógio monotônico", () => {
    const running = timer({
      endsAt: "2026-12-20T12:00:30.000Z",
      remainingMs: 30_000,
    });
    expect(remainingMsFor(running, "2026-12-20T12:00:00.000Z", 100, 100)).toBe(30_000);
    expect(remainingMsFor(running, "2026-12-20T12:00:00.000Z", 100, 5_100)).toBe(25_000);
    expect(remainingMsFor(running, "2026-12-20T12:00:00.000Z", 100, 31_100)).toBe(0);
    expect(remainingMsFor(running, "2026-12-20T12:00:00.000Z", 100, 90)).toBe(30_000);
    expect(
      remainingMsFor(timer({ state: "paused", endsAt: null, remainingMs: 12_000 }), "", 0, 9_999),
    ).toBe(12_000);
    expect(
      remainingMsFor(
        timer({ state: "finished", endsAt: null, remainingMs: 0 }),
        "2026-12-20T12:00:00.000Z",
        0,
        9_999,
      ),
    ).toBe(0);
  });

  it("mapeia os quatro estados para os controles corretos", () => {
    expect(timerControls(undefined)).toEqual([
      { action: "startFocus", label: "Iniciar", primary: true },
    ]);
    expect(timerControls(timer())).toEqual([
      { action: "pause", label: "Pausar", primary: true },
      { action: "reset", label: "Zerar", primary: false },
    ]);
    expect(timerControls(timer({ state: "paused", endsAt: null, remainingMs: 735_000 }))).toEqual([
      { action: "resume", label: "Retomar", primary: true },
      { action: "reset", label: "Zerar", primary: false },
    ]);
    expect(
      timerControls(timer({ state: "paused", endsAt: null, remainingMs: FOCUS_DURATION_MS })),
    ).toEqual([
      { action: "resume", label: "Iniciar", primary: true },
      { action: "reset", label: "Zerar", primary: false },
    ]);
    expect(
      timerControls(
        timer({ mode: "break", state: "paused", endsAt: null, remainingMs: BREAK_DURATION_MS }),
      ),
    ).toEqual([
      { action: "resume", label: "Iniciar", primary: true },
      { action: "reset", label: "Zerar", primary: false },
    ]);
    expect(timerControls(timer({ state: "finished", endsAt: null, remainingMs: 0 }))).toEqual([
      { action: "startBreak", label: "Iniciar pausa curta", primary: true },
      { action: "startFocus", label: "Iniciar novo foco", primary: false },
      { action: "reset", label: "Zerar", primary: false },
    ]);
    expect(
      timerControls(timer({ mode: "break", state: "finished", endsAt: null, remainingMs: 0 })),
    ).toEqual([
      { action: "startFocus", label: "Iniciar novo foco", primary: true },
      { action: "reset", label: "Zerar", primary: false },
    ]);
  });

  it("descreve timer oculto e alerta de fim de ciclo com a tarefa", () => {
    expect(describeHiddenTimer(timer(), 735_000, "Revisar orçamento")).toContain(
      "Timer ativo oculto pelo filtro: “Revisar orçamento” · Foco 12:15 · 0 ciclos.",
    );
    expect(
      describeHiddenTimer(
        timer({ state: "paused", endsAt: null, remainingMs: 735_000 }),
        735_000,
        "Revisar orçamento",
      ),
    ).toContain("Timer pausado oculto pelo filtro");
    expect(
      describeHiddenTimer(
        timer({ state: "finished", endsAt: null, remainingMs: 0, focusCycles: 1 }),
        0,
        "Revisar orçamento",
      ),
    ).toContain("Timer concluído oculto pelo filtro");
    expect(finishAlertMessage({ mode: "focus", focusCycles: 1 }, "Revisar")).toContain(
      "Foco concluído em “Revisar”. +1 ciclo salvo (1 ciclo no total).",
    );
    expect(finishAlertMessage({ mode: "break", focusCycles: 1 }, "Revisar")).toContain(
      "Pausa curta concluída em “Revisar”.",
    );
  });

  it("apresenta timer compacto em Hoje/Em andamento e preserva ciclos ativos fora delas", () => {
    expect(
      cardTimerPresentation(undefined, FOCUS_DURATION_MS, { column: "backlog", cycles: 0 }),
    ).toEqual({
      visible: false,
      active: false,
      statusLabel: "Parado",
      primary: null,
      secondary: [],
    });
    expect(
      cardTimerPresentation(undefined, FOCUS_DURATION_MS, { column: "backlog", cycles: 2 }),
    ).toEqual({
      visible: false,
      active: false,
      statusLabel: "Parado",
      primary: null,
      secondary: [],
    });
    expect(
      cardTimerPresentation(undefined, FOCUS_DURATION_MS, { column: "done", cycles: 1 }),
    ).toMatchObject({ visible: false, primary: null, secondary: [] });

    for (const column of ["today", "doing"] as const) {
      const idle = cardTimerPresentation(undefined, FOCUS_DURATION_MS, { column, cycles: 0 });
      expect(idle).toMatchObject({
        visible: true,
        active: false,
        statusLabel: "Parado",
        primary: { action: "startFocus", label: "Iniciar" },
        secondary: [],
      });
    }

    const running = cardTimerPresentation(timer(), 735_000, { column: "doing", cycles: 1 });
    expect(running).toMatchObject({
      visible: true,
      active: true,
      statusLabel: "Foco",
      primary: { action: "pause", label: "Pausar" },
      secondary: [{ action: "reset", label: "Zerar" }],
    });
    // Timer em execução/pausado movido manualmente para Backlog/Concluído não fica órfão.
    expect(cardTimerPresentation(timer(), 735_000, { column: "backlog", cycles: 1 })).toMatchObject(
      {
        visible: true,
        active: true,
        statusLabel: "Foco",
        primary: { action: "pause", label: "Pausar" },
        secondary: [{ action: "reset", label: "Zerar" }],
      },
    );
    const paused = cardTimerPresentation(
      timer({ state: "paused", endsAt: null, remainingMs: 735_000 }),
      735_000,
      { column: "today", cycles: 1 },
    );
    expect(paused).toMatchObject({
      visible: true,
      active: true,
      statusLabel: "Foco",
      primary: { action: "resume", label: "Retomar" },
      secondary: [{ action: "reset", label: "Zerar" }],
    });
    expect(
      cardTimerPresentation(
        timer({ state: "paused", endsAt: null, remainingMs: 735_000 }),
        735_000,
        {
          column: "done",
          cycles: 1,
        },
      ),
    ).toMatchObject({ visible: true, active: true, primary: { action: "resume" } });
    const reset = cardTimerPresentation(
      timer({ state: "paused", endsAt: null, remainingMs: FOCUS_DURATION_MS }),
      FOCUS_DURATION_MS,
      { column: "today", cycles: 1 },
    );
    expect(reset).toMatchObject({
      visible: true,
      active: false,
      statusLabel: "Parado",
      primary: { action: "resume", label: "Iniciar" },
      secondary: [{ action: "reset", label: "Zerar" }],
    });
    const finishedFocus = cardTimerPresentation(
      timer({ state: "finished", endsAt: null, remainingMs: 0, focusCycles: 1 }),
      0,
      { column: "doing", cycles: 1 },
    );
    expect(finishedFocus).toMatchObject({
      visible: true,
      active: false,
      statusLabel: "Concluído",
      primary: { action: "startBreak", label: "Iniciar pausa curta" },
      secondary: [
        { action: "startFocus", label: "Iniciar novo foco" },
        { action: "reset", label: "Zerar" },
      ],
    });
    // Fora de Hoje/Em andamento, ciclo concluído não vira caixa ociosa nem oferece novo foco.
    expect(
      cardTimerPresentation(
        timer({ state: "finished", endsAt: null, remainingMs: 0, focusCycles: 1 }),
        0,
        { column: "backlog", cycles: 1 },
      ),
    ).toMatchObject({ visible: false, primary: null, secondary: [] });
    const finishedBreak = cardTimerPresentation(
      timer({ mode: "break", state: "finished", endsAt: null, remainingMs: 0 }),
      0,
      { column: "doing", cycles: 1 },
    );
    expect(finishedBreak).toMatchObject({
      visible: true,
      statusLabel: "Pausa concluída",
      primary: { action: "startFocus", label: "Iniciar novo foco" },
      secondary: [{ action: "reset", label: "Zerar" }],
    });
    expect(
      cardTimerPresentation(
        timer({ mode: "break", state: "finished", endsAt: null, remainingMs: 0 }),
        0,
        { column: "done", cycles: 1 },
      ),
    ).toMatchObject({ visible: false, primary: null, secondary: [] });
    expect(
      cardTimerPresentation(timer({ mode: "break", remainingMs: 180_000 }), 180_000, {
        column: "today",
        cycles: 1,
      }),
    ).toMatchObject({ statusLabel: "Pausa curta", primary: { label: "Pausar" } });
  });
});
