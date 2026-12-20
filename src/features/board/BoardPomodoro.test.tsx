import { act } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PomodoroAction, PomodoroTimer } from "../../api/pomodoro";
import { Board } from "./Board";
import type { Task } from "./model";
import { FOCUS_DURATION_MS } from "./pomodoro";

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
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(window, "AudioContext");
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

function errorBody(code: string, message: string) {
  return { error: { code, message } };
}

async function flush(times = 8) {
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
  await flush();
}

async function rerenderBoard(props: Parameters<typeof Board>[0]) {
  await act(async () => {
    root?.render(<Board {...props} />);
  });
  await flush();
}

interface Harness {
  state: {
    revision: bigint;
    tasks: Task[];
    timers: Map<string, PomodoroTimer>;
    postCalls: Array<{
      operationId: string;
      taskId: string;
      revision: string;
      action: PomodoroAction;
    }>;
    getCalls: number;
    taskGetCalls: number;
    failNextPost: { status: number; code: string; message: string } | null;
    pomodoroGetError: { status: number; code: string; message: string } | null;
    postGate: { action: PomodoroAction; gate: ReturnType<typeof deferred<void>> } | null;
  };
  setRunning(taskId: string, remainingMs: number, overrides?: Partial<PomodoroTimer>): void;
  snapshot(): {
    revision: string;
    serverNow: string;
    timers: PomodoroTimer[];
    pausedTaskId?: string;
  };
}

function createHarness(
  initialTasks: readonly Task[],
  initialTimers: readonly PomodoroTimer[] = [],
): Harness {
  const state: Harness["state"] = {
    revision: 0n,
    tasks: initialTasks.map((task) => ({ ...task })),
    timers: new Map(initialTimers.map((timer) => [timer.taskId, { ...timer }])),
    postCalls: [],
    getCalls: 0,
    taskGetCalls: 0,
    failNextPost: null,
    pomodoroGetError: null,
    postGate: null,
  };

  function cyclesFor(taskId: string): number {
    return state.tasks.find((task) => task.id === taskId)?.focusCycles ?? 0;
  }

  function snapshot() {
    const now = Date.now();
    const serverNow = new Date(now).toISOString();
    const timers = [...state.timers.values()].map((timer) => {
      const focusCycles = cyclesFor(timer.taskId);
      if (timer.state === "running" && timer.endsAt !== null) {
        return {
          ...timer,
          focusCycles,
          remainingMs: Math.max(0, Date.parse(timer.endsAt) - now),
        };
      }
      return { ...timer, focusCycles };
    });
    return { revision: String(state.revision), serverNow, timers };
  }

  function runningTimer(): PomodoroTimer | undefined {
    return [...state.timers.values()].find((timer) => timer.state === "running");
  }

  function remainingOf(timer: PomodoroTimer): number {
    if (timer.state === "running" && timer.endsAt !== null) {
      return Math.max(0, Date.parse(timer.endsAt) - Date.now());
    }
    return timer.remainingMs;
  }

  function activate(
    taskId: string,
    mode: "focus" | "break",
    remainingMs: number,
  ): string | undefined {
    let pausedTaskId: string | undefined;
    const running = runningTimer();
    if (running && running.taskId !== taskId) {
      state.timers.set(running.taskId, {
        ...running,
        state: "paused",
        endsAt: null,
        remainingMs: remainingOf(running),
      });
      pausedTaskId = running.taskId;
    }
    state.timers.set(taskId, {
      taskId,
      mode,
      state: "running",
      remainingMs: 0,
      endsAt: new Date(Date.now() + remainingMs).toISOString(),
      focusCycles: cyclesFor(taskId),
    });
    return pausedTaskId;
  }

  function applyAction(taskId: string, action: PomodoroAction): { status: number; body: unknown } {
    const timer = state.timers.get(taskId);
    const running = runningTimer();
    if (running && remainingOf(running) <= 0 && action !== "complete") {
      return { status: 409, body: errorBody("TIMER_DUE", "Conclua o timer vencido.") };
    }
    let pausedTaskId: string | undefined;
    if (action === "startFocus") {
      if (timer && timer.state !== "finished") {
        return { status: 409, body: errorBody("TIMER_STALE", "O timer mudou.") };
      }
      pausedTaskId = activate(taskId, "focus", FOCUS_DURATION_MS);
    } else if (action === "startBreak") {
      if (timer?.mode !== "focus" || timer.state !== "finished") {
        return { status: 409, body: errorBody("TIMER_STALE", "O timer mudou.") };
      }
      pausedTaskId = activate(taskId, "break", 300_000);
    } else if (action === "resume") {
      if (timer?.state !== "paused") {
        return { status: 409, body: errorBody("TIMER_STALE", "O timer mudou.") };
      }
      pausedTaskId = activate(taskId, timer.mode, timer.remainingMs);
    } else if (action === "pause") {
      if (timer?.state !== "running") {
        return { status: 409, body: errorBody("TIMER_STALE", "O timer mudou.") };
      }
      state.timers.set(taskId, {
        ...timer,
        state: "paused",
        endsAt: null,
        remainingMs: remainingOf(timer),
      });
    } else if (action === "reset") {
      const mode = timer?.mode ?? "focus";
      state.timers.set(taskId, {
        taskId,
        mode,
        state: "paused",
        endsAt: null,
        remainingMs: mode === "focus" ? FOCUS_DURATION_MS : 300_000,
        focusCycles: cyclesFor(taskId),
      });
    } else if (action === "complete") {
      if (timer?.state !== "running" || remainingOf(timer) > 0) {
        return { status: 409, body: errorBody("TIMER_STALE", "O timer mudou.") };
      }
      state.timers.set(taskId, {
        ...timer,
        state: "finished",
        endsAt: null,
        remainingMs: 0,
      });
      if (timer.mode === "focus") {
        state.tasks = state.tasks.map((task) =>
          task.id === taskId ? { ...task, focusCycles: (task.focusCycles ?? 0) + 1 } : task,
        );
      }
    }
    state.revision += 1n;
    const next = snapshot();
    return {
      status: 200,
      body: pausedTaskId === undefined ? next : { ...next, pausedTaskId },
    };
  }

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const path = new URL(url, "http://localhost").pathname;
    const method = init?.method ?? "GET";
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    if (path === "/api/tasks" && method === "GET") {
      state.taskGetCalls += 1;
      return jsonResponse({
        tasks: state.tasks.map((task) => ({ ...task, focusCycles: task.focusCycles ?? 0 })),
      });
    }
    if (path === "/api/pomodoro" && method === "GET") {
      state.getCalls += 1;
      if (state.pomodoroGetError !== null) {
        return jsonResponse(
          errorBody(state.pomodoroGetError.code, state.pomodoroGetError.message),
          state.pomodoroGetError.status,
        );
      }
      return jsonResponse(snapshot());
    }
    if (path === "/api/pomodoro" && method === "POST") {
      const intent = {
        operationId: String(body.operationId),
        taskId: String(body.taskId),
        revision: String(body.revision),
        action: body.action as PomodoroAction,
      };
      state.postCalls.push(intent);
      if (state.postGate !== null && state.postGate.action === intent.action) {
        const gate = state.postGate;
        state.postGate = null;
        await gate.gate.promise;
      }
      if (state.failNextPost !== null) {
        const failure = state.failNextPost;
        state.failNextPost = null;
        return jsonResponse(errorBody(failure.code, failure.message), failure.status);
      }
      if (!state.tasks.some((task) => task.id === intent.taskId)) {
        return jsonResponse(errorBody("TASK_NOT_FOUND", "Tarefa não encontrada."), 404);
      }
      if (intent.revision !== String(state.revision)) {
        return jsonResponse(errorBody("TIMER_STALE", "O timer mudou."), 409);
      }
      const result = applyAction(intent.taskId, intent.action);
      return jsonResponse(result.body, result.status);
    }
    const deleteMatch = /^\/api\/tasks\/([^/]+)$/u.exec(path);
    if (deleteMatch && method === "DELETE") {
      const id = decodeURIComponent(deleteMatch[1] ?? "");
      const existed = state.tasks.some((task) => task.id === id);
      if (!existed) {
        return jsonResponse(errorBody("TASK_NOT_FOUND", "Tarefa não encontrada."), 404);
      }
      state.tasks = state.tasks.filter((task) => task.id !== id);
      if (state.timers.delete(id)) {
        state.revision += 1n;
      }
      return jsonResponse({ deletedId: id });
    }
    return jsonResponse(errorBody("NOT_FOUND", "Rota não encontrada."), 404);
  });

  return {
    state,
    setRunning(taskId, remainingMs, overrides = {}) {
      state.timers.set(taskId, {
        taskId,
        mode: "focus",
        state: "running",
        remainingMs,
        endsAt: new Date(Date.now() + remainingMs).toISOString(),
        focusCycles: cyclesFor(taskId),
        ...overrides,
      });
    },
    snapshot,
  };
}

function cardByTitle(title: string): HTMLElement {
  const cards = [...(container?.querySelectorAll<HTMLElement>(".task-card") ?? [])];
  const card = cards.find((item) => item.querySelector(".task-title")?.textContent === title);
  if (!card) {
    throw new Error(`Card ausente: ${title}`);
  }
  return card;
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
  if (MENU_LABELS.has(text)) {
    const more = (scope as ParentNode).querySelector<HTMLButtonElement>(".card-more");
    if (more) {
      flushSync(() => {
        more.click();
      });
      return findButtonByText(scope, text);
    }
  }
  return undefined;
}

function clickButton(scope: ParentNode, text: string) {
  const button = buttonByText(scope, text);
  if (!button) {
    throw new Error(`Botão ausente: ${text}`);
  }
  act(() => {
    button.click();
  });
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

const twoTasks: readonly Task[] = [
  { id: "a", title: "Tarefa A", column: "today" },
  { id: "b", title: "Tarefa B", column: "backlog" },
];

describe("Pomodoro no quadro", () => {
  it("mostra Parado 25:00, 0 ciclos e Iniciar com som inicialmente silenciado", async () => {
    const harness = createHarness(twoTasks);
    await renderBoard();

    const card = cardByTitle("Tarefa A");
    expect(card.querySelector(".timer-mode")?.textContent).toBe("Parado");
    expect(card.querySelector(".timer-display")?.textContent).toBe("25:00");
    expect(card.querySelector(".focus-cycles")?.textContent).toBe("0 ciclos");
    expect(buttonByText(card, "Iniciar")).toBeDefined();
    expect(container?.querySelector(".sound-toggle")?.textContent).toBe("Som suave: Silenciado");
    expect(container?.querySelector(".sound-toggle")?.getAttribute("aria-pressed")).toBe("false");
    expect(harness.state.getCalls).toBe(1);
    expect(harness.state.taskGetCalls).toBe(1);
    expect(container?.querySelector(".board-alert")).toBeNull();
  });

  it("inicia foco, pausa, retoma, zera e retoma pelo botão Iniciar após reset", async () => {
    const harness = createHarness(twoTasks);
    await renderBoard();
    const card = cardByTitle("Tarefa A");

    clickButton(card, "Iniciar");
    await flush();
    expect(harness.state.postCalls[0]).toMatchObject({
      taskId: "a",
      revision: "0",
      action: "startFocus",
    });
    expect(harness.state.postCalls[0]?.operationId).toMatch(
      /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/iu,
    );
    expect(card.querySelector(".task-timer")?.getAttribute("data-timer-state")).toBe("running");
    expect(buttonByText(card, "Pausar")).toBeDefined();
    expect(buttonByText(card, "Zerar")).toBeDefined();

    clickButton(card, "Pausar");
    await flush();
    expect(harness.state.postCalls[1]).toMatchObject({ action: "pause", revision: "1" });
    expect(card.querySelector(".task-timer")?.getAttribute("data-timer-state")).toBe("paused");
    expect(buttonByText(card, "Retomar")).toBeDefined();

    clickButton(card, "Retomar");
    await flush();
    expect(harness.state.postCalls[2]).toMatchObject({ action: "resume", revision: "2" });
    expect(card.querySelector(".task-timer")?.getAttribute("data-timer-state")).toBe("running");

    clickButton(card, "Zerar");
    await flush();
    expect(harness.state.postCalls[3]).toMatchObject({ action: "reset", revision: "3" });
    expect(card.querySelector(".timer-display")?.textContent).toBe("25:00");
    expect(buttonByText(card, "Iniciar")).toBeDefined();
    expect(buttonByText(card, "Retomar")).toBeUndefined();

    clickButton(card, "Iniciar");
    await flush();
    expect(harness.state.postCalls[4]).toMatchObject({ action: "resume", revision: "4" });
    expect(card.querySelector(".task-timer")?.getAttribute("data-timer-state")).toBe("running");
  });

  it("pausa curta usa resume após pausa e após reset, e finished oferece startBreak ou startFocus", async () => {
    const harness = createHarness(
      [
        { id: "a", title: "Tarefa A", column: "today", focusCycles: 1 },
        { id: "b", title: "Tarefa B", column: "backlog" },
      ],
      [
        {
          taskId: "a",
          mode: "break",
          state: "paused",
          remainingMs: 180_000,
          endsAt: null,
          focusCycles: 1,
        },
      ],
    );
    await renderBoard();
    const card = cardByTitle("Tarefa A");
    expect(card.querySelector(".timer-mode")?.textContent).toBe("Pausa curta");
    expect(card.querySelector(".timer-display")?.textContent).toBe("03:00");
    expect(card.querySelector(".focus-cycles")?.textContent).toBe("1 ciclo");
    clickButton(card, "Retomar");
    await flush();
    expect(harness.state.postCalls[0]).toMatchObject({ action: "resume", revision: "0" });
    expect(card.querySelector(".task-timer")?.getAttribute("data-timer-mode")).toBe("break");

    clickButton(card, "Zerar");
    await flush();
    expect(card.querySelector(".timer-display")?.textContent).toBe("05:00");
    expect(buttonByText(card, "Iniciar")).toBeDefined();
    clickButton(card, "Iniciar");
    await flush();
    expect(harness.state.postCalls[2]).toMatchObject({ action: "resume", revision: "2" });

    // Leva a pausa curta a vencida e conclui pelo fluxo real do controlador.
    stateSetOverdue(harness, "a");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    // O snapshot local ainda tem prazo; uma leitura de foco reconcilia o vencimento.
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush();
    expect(harness.state.postCalls[3]).toMatchObject({ action: "complete" });
    expect(buttonByText(card, "Iniciar novo foco")).toBeDefined();
    expect(buttonByText(card, "Iniciar pausa curta")).toBeUndefined();
    expect(card.querySelector(".focus-cycles")?.textContent).toBe("1 ciclo");
    clickButton(card, "Iniciar novo foco");
    await flush();
    expect(harness.state.postCalls[4]).toMatchObject({ action: "startFocus" });
  });

  it("iniciar em outro card pausa o anterior, preserva o tempo e avisa qual tarefa foi pausada", async () => {
    const harness = createHarness(twoTasks);
    await renderBoard();
    const cardA = cardByTitle("Tarefa A");
    const cardB = cardByTitle("Tarefa B");

    clickButton(cardA, "Iniciar");
    await flush();
    harness.setRunning("a", 45_000);
    // Atualiza o snapshot local de A para 45 s restantes via leitura de foco.
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush();
    expect(cardA.querySelector(".timer-display")?.textContent).toBe("00:45");

    clickButton(cardB, "Iniciar foco");
    await flush();
    const notice = container?.querySelector(".pomodoro-notice");
    expect(notice?.textContent).toContain(
      "A tarefa “Tarefa A” foi pausada para manter um timer ativo por vez.",
    );
    expect(cardA.querySelector(".task-timer")?.getAttribute("data-timer-state")).toBe("paused");
    expect(cardA.querySelector(".timer-display")?.textContent).toBe("00:45");
    expect(buttonByText(cardA, "Retomar")).toBeDefined();
    expect(cardB.querySelector(".task-timer")?.getAttribute("data-timer-state")).toBe("running");
    expect(buttonByText(cardB, "Pausar")).toBeDefined();
  });

  it("fim do foco mostra Salvando ciclo (+1)…, envia complete uma vez e credita +1 ao confirmar", async () => {
    const harness = createHarness(
      [{ id: "a", title: "Tarefa A", column: "today", focusCycles: 0 }, twoTasks[1] as Task],
      [
        {
          taskId: "a",
          mode: "focus",
          state: "running",
          remainingMs: 0,
          endsAt: new Date(Date.now() - 10).toISOString(),
          focusCycles: 0,
        },
      ],
    );
    const gate = deferred<void>();
    harness.state.postGate = { action: "complete", gate };
    await renderBoard();
    const card = cardByTitle("Tarefa A");

    await flush();
    expect(harness.state.postCalls.filter((call) => call.action === "complete")).toHaveLength(1);
    expect(card.querySelector(".timer-display")?.textContent).toBe("00:00");
    expect(card.querySelector(".timer-saving")?.textContent).toBe("Salvando ciclo (+1)…");
    expect(card.querySelector(".focus-cycles")?.textContent).toBe("0 ciclos");
    expect(harness.state.taskGetCalls).toBe(1);
    expect(buttonByText(card, "Pausar")?.disabled).toBe(true);

    await flush();
    expect(harness.state.postCalls.filter((call) => call.action === "complete")).toHaveLength(1);

    await act(async () => {
      gate.resolve();
    });
    await flush();
    const alert = container?.querySelector(".pomodoro-finish-alert");
    expect(alert?.getAttribute("role")).toBe("alert");
    expect(alert?.textContent).toContain(
      "Foco concluído em “Tarefa A”. +1 ciclo salvo (1 ciclo no total).",
    );
    expect(card.querySelector(".timer-display")?.textContent).toBe("00:00");
    expect(card.querySelector(".focus-cycles")?.textContent).toBe("1 ciclo");
    expect(card.querySelector(".timer-saving")).toBeNull();
    expect(harness.state.taskGetCalls).toBeGreaterThanOrEqual(2);
    expect(harness.state.postCalls.filter((call) => call.action === "complete")).toHaveLength(1);
    expect(buttonByText(card, "Iniciar pausa curta")).toBeDefined();
    expect(buttonByText(card, "Iniciar novo foco")).toBeDefined();

    clickButton(card, "Iniciar pausa curta");
    await flush();
    expect(harness.state.postCalls.at(-1)).toMatchObject({ action: "startBreak" });
    expect(card.querySelector(".task-timer")?.getAttribute("data-timer-mode")).toBe("break");
    expect(card.querySelector(".timer-display")?.textContent).toBe("05:00");
  });

  it("falha ao salvar ciclo mantém 00:00, não soma localmente e Tentar novamente reutiliza o operationId", async () => {
    const harness = createHarness(
      [{ id: "a", title: "Tarefa A", column: "today", focusCycles: 0 }, twoTasks[1] as Task],
      [
        {
          taskId: "a",
          mode: "focus",
          state: "running",
          remainingMs: 0,
          endsAt: new Date(Date.now() - 10).toISOString(),
          focusCycles: 0,
        },
      ],
    );
    harness.state.failNextPost = { status: 503, code: "UNAVAILABLE", message: "Indisponível." };
    await renderBoard();
    const card = cardByTitle("Tarefa A");

    await flush();
    const alert = container?.querySelector(".pomodoro-error");
    expect(alert?.getAttribute("role")).toBe("alert");
    expect(alert?.textContent).toContain("Não foi possível salvar o ciclo concluído.");
    expect(card.querySelector(".timer-display")?.textContent).toBe("00:00");
    expect(card.querySelector(".focus-cycles")?.textContent).toBe("0 ciclos");
    expect(harness.state.postCalls).toHaveLength(1);

    await flush(12);
    expect(harness.state.postCalls).toHaveLength(1);

    clickButton(container as HTMLElement, "Tentar novamente");
    await flush();
    expect(harness.state.postCalls).toHaveLength(2);
    expect(harness.state.postCalls[1]?.operationId).toBe(harness.state.postCalls[0]?.operationId);
    expect(harness.state.postCalls[1]?.revision).toBe(harness.state.postCalls[0]?.revision);
    expect(harness.state.postCalls[1]?.action).toBe("complete");
    expect(container?.querySelector(".pomodoro-error")).toBeNull();
    expect(card.querySelector(".focus-cycles")?.textContent).toBe("1 ciclo");
    expect(container?.querySelector(".pomodoro-finish-alert")?.textContent).toContain("+1 ciclo");
  });

  it("TIMER_STALE reconcilia por GET sem repetir o comando obsoleto", async () => {
    const harness = createHarness(twoTasks);
    await renderBoard();
    const card = cardByTitle("Tarefa A");
    harness.state.failNextPost = { status: 409, code: "TIMER_STALE", message: "Mudou." };
    harness.setRunning("b", 60_000);
    harness.state.revision = 3n;

    clickButton(card, "Iniciar");
    await flush();
    expect(harness.state.postCalls).toHaveLength(1);
    expect(container?.querySelector(".pomodoro-notice")?.textContent).toContain(
      "O timer mudou em outro aparelho. O estado foi atualizado.",
    );
    expect(harness.state.getCalls).toBeGreaterThanOrEqual(2);
    expect(
      cardByTitle("Tarefa B").querySelector(".task-timer")?.getAttribute("data-timer-state"),
    ).toBe("running");
    expect(harness.state.postCalls).toHaveLength(1);
  });

  it("TIMER_DUE reconcilia, conclui o ciclo vencido e só então libera nova ação", async () => {
    const harness = createHarness(twoTasks);
    harness.setRunning("a", 30_000);
    await renderBoard();
    const card = cardByTitle("Tarefa A");
    harness.state.failNextPost = { status: 409, code: "TIMER_DUE", message: "Vencido." };
    harness.state.timers.set("a", {
      taskId: "a",
      mode: "focus",
      state: "running",
      remainingMs: 0,
      endsAt: new Date(Date.now() - 5).toISOString(),
      focusCycles: 0,
    });

    clickButton(card, "Pausar");
    await flush(12);
    expect(harness.state.postCalls.map((call) => call.action)).toEqual(["pause", "complete"]);
    expect(container?.querySelector(".pomodoro-notice")?.textContent).toContain(
      "Um ciclo terminou antes desta ação.",
    );
    expect(card.querySelector(".focus-cycles")?.textContent).toBe("1 ciclo");
    expect(container?.querySelector(".pomodoro-finish-alert")).not.toBeNull();
  });

  it("mostra barra de timer oculto com Pausar e Voltar ao card, e voltar limpa filtro e foca o card", async () => {
    const harness = createHarness(twoTasks);
    await renderBoard();
    clickButton(cardByTitle("Tarefa A"), "Iniciar");
    await flush();
    expect(harness.state.timers.get("a")?.state).toBe("running");

    const search = container?.querySelector<HTMLInputElement>("#board-filter-search");
    if (!search) {
      throw new Error("Busca ausente.");
    }
    act(() => {
      setInputValue(search, "Tarefa B");
    });
    await flush();
    const bar = container?.querySelector(".pomodoro-hidden-bar");
    expect(bar?.textContent).toContain("Timer ativo oculto pelo filtro: “Tarefa A” · Foco");
    expect(bar?.textContent).toContain("Voltar ao card");
    expect(buttonByText(bar as HTMLElement, "Pausar")).toBeDefined();
    expect(buttonByText(bar as HTMLElement, "Zerar")).toBeUndefined();

    clickButton(bar as HTMLElement, "Pausar");
    await flush();
    const pausedBar = container?.querySelector(".pomodoro-hidden-bar");
    expect(pausedBar?.textContent).toContain("Timer pausado oculto pelo filtro");
    expect(buttonByText(pausedBar as HTMLElement, "Retomar")).toBeDefined();

    clickButton(pausedBar as HTMLElement, "Voltar ao card");
    await flush();
    expect(search.value).toBe("");
    expect(cardByTitle("Tarefa A")).toBeDefined();
    expect(container?.querySelector(".pomodoro-hidden-bar")).toBeNull();
    expect(document.activeElement?.getAttribute("data-task-id")).toBe("a");
    expect(container?.querySelector(".pomodoro-notice")).toBeNull();
  });

  it("exclusão de tarefa com timer avisa que o timer será encerrado e o remove ao confirmar", async () => {
    const harness = createHarness(twoTasks);
    await renderBoard();
    clickButton(cardByTitle("Tarefa A"), "Iniciar");
    await flush();
    expect(harness.state.timers.has("a")).toBe(true);

    clickButton(cardByTitle("Tarefa A"), "Excluir");
    await flush();
    const dialog = container?.querySelector("dialog");
    expect(dialog?.textContent).toContain(
      "O timer desta tarefa será encerrado com segurança e não poderá ser retomado.",
    );
    clickButton(dialog as HTMLElement, "Confirmar exclusão");
    await flush(10);
    expect(harness.state.timers.has("a")).toBe(false);
    expect(container?.querySelector('[data-task-id="a"]')).toBeNull();
    expect(container?.querySelector(".pomodoro-hidden-bar")).toBeNull();
    expect(container?.querySelector(".pomodoro-finish-alert")).toBeNull();
    expect(harness.state.getCalls).toBeGreaterThanOrEqual(2);
  });

  it("som ligado por gesto toca no fim do ciclo; áudio bloqueado avisa sem quebrar o alerta visual", async () => {
    const started: string[] = [];
    class FakeOscillator {
      type = "sine";
      frequency = { setValueAtTime: () => {}, linearRampToValueAtTime: () => {} };
      connect = () => {};
      start = (time: number) => {
        started.push(`start:${time}`);
      };
      stop = () => {};
    }
    class FakeGain {
      gain = { setValueAtTime: () => {}, linearRampToValueAtTime: () => {} };
      connect = () => {};
    }
    class FakeAudioContext {
      state = "running";
      currentTime = 1;
      destination = {};
      resume = () => Promise.resolve();
      close = () => Promise.resolve();
      createOscillator = () => new FakeOscillator();
      createGain = () => new FakeGain();
    }
    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      value: FakeAudioContext,
    });

    const harness = createHarness(
      [{ id: "a", title: "Tarefa A", column: "today", focusCycles: 0 }, twoTasks[1] as Task],
      [
        {
          taskId: "a",
          mode: "focus",
          state: "running",
          remainingMs: 0,
          endsAt: new Date(Date.now() - 10).toISOString(),
          focusCycles: 0,
        },
      ],
    );
    await renderBoard();
    await flush();
    expect(container?.querySelector(".pomodoro-finish-alert")).not.toBeNull();
    expect(started).toHaveLength(0);
    clickButton(container as HTMLElement, "Dispensar alerta de fim de ciclo");
    await flush();

    const toggle = container?.querySelector<HTMLButtonElement>(".sound-toggle");
    act(() => {
      toggle?.click();
    });
    await flush();
    expect(toggle?.textContent).toBe("Som suave: Ligado");
    expect(toggle?.getAttribute("aria-pressed")).toBe("true");
    expect(container?.querySelector(".pomodoro-audio-warning")).toBeNull();

    // Novo ciclo concluído por outro aparelho é observado pela leitura de foco e toca o som.
    harness.state.revision += 1n;
    harness.state.timers.set("b", {
      taskId: "b",
      mode: "focus",
      state: "finished",
      remainingMs: 0,
      endsAt: null,
      focusCycles: 1,
    });
    harness.state.tasks = harness.state.tasks.map((task) =>
      task.id === "b" ? { ...task, focusCycles: 1 } : task,
    );
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush();
    expect(started.length).toBeGreaterThan(0);
    expect(container?.querySelector(".pomodoro-finish-alert")?.textContent).toContain(
      "Foco concluído em “Tarefa B”.",
    );

    // Segundo cenário: navegador bloqueia o áudio.
    Reflect.deleteProperty(window, "AudioContext");
    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      value: class BlockedAudioContext {
        constructor() {
          throw new Error("bloqueado");
        }
      },
    });
    act(() => {
      toggle?.click();
    });
    await flush();
    expect(toggle?.textContent).toBe("Som suave: Silenciado");
    act(() => {
      toggle?.click();
    });
    await flush();
    expect(toggle?.textContent).toBe("Som suave: Ligado");
    const warning = container?.querySelector(".pomodoro-audio-warning");
    expect(warning?.textContent).toContain("O navegador bloqueou o som suave.");
    expect(container?.querySelector(".pomodoro-finish-alert")).not.toBeNull();
    expect(buttonByText(warning as HTMLElement, "Tentar ligar o som")).toBeDefined();
  });

  it("401 no Pomodoro encerra a sessão e a troca de conta limpa timers e preferência de som", async () => {
    const expired = vi.fn();
    const harness = createHarness(twoTasks, [
      {
        taskId: "a",
        mode: "focus",
        state: "running",
        remainingMs: 30_000,
        endsAt: new Date(Date.now() + 30_000).toISOString(),
        focusCycles: 0,
      },
    ]);
    await renderBoard({ userId: "u1", onSessionExpired: expired });
    expect(
      cardByTitle("Tarefa A").querySelector(".task-timer")?.getAttribute("data-timer-state"),
    ).toBe("running");
    const toggle = container?.querySelector<HTMLButtonElement>(".sound-toggle");
    act(() => {
      toggle?.click();
    });
    await flush();
    expect(toggle?.textContent).toBe("Som suave: Ligado");

    harness.state.timers.clear();
    await rerenderBoard({ userId: "u2", onSessionExpired: expired });
    expect(
      cardByTitle("Tarefa A").querySelector(".task-timer")?.getAttribute("data-timer-state"),
    ).toBe("idle");
    expect(cardByTitle("Tarefa A").querySelector(".timer-display")?.textContent).toBe("25:00");
    expect(container?.querySelector(".sound-toggle")?.textContent).toBe("Som suave: Silenciado");
    expect(harness.state.getCalls).toBeGreaterThanOrEqual(2);
    expect(expired).not.toHaveBeenCalled();

    harness.state.pomodoroGetError = {
      status: 401,
      code: "SESSION_REQUIRED",
      message: "Entre para continuar.",
    };
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush();
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it("leitura periódica a cada 5 s atualiza o snapshot e recarrega o quadro quando a revisão muda", async () => {
    vi.useFakeTimers();
    const harness = createHarness(twoTasks);
    await renderBoard();
    expect(harness.state.getCalls).toBe(1);
    expect(harness.state.taskGetCalls).toBe(1);

    harness.state.revision = 2n;
    harness.state.timers.set("a", {
      taskId: "a",
      mode: "focus",
      state: "finished",
      remainingMs: 0,
      endsAt: null,
      focusCycles: 1,
    });
    harness.state.tasks = harness.state.tasks.map((task) =>
      task.id === "a" ? { ...task, focusCycles: 1 } : task,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    await flush(10);
    expect(harness.state.getCalls).toBe(2);
    expect(harness.state.taskGetCalls).toBeGreaterThanOrEqual(2);
    expect(cardByTitle("Tarefa A").querySelector(".focus-cycles")?.textContent).toBe("1 ciclo");
    expect(container?.querySelector(".pomodoro-finish-alert")?.textContent).toContain(
      "Foco concluído em “Tarefa A”.",
    );
  });
});

function stateSetOverdue(harness: Harness, taskId: string) {
  const timer = harness.state.timers.get(taskId);
  if (!timer) {
    return;
  }
  harness.state.timers.set(taskId, {
    ...timer,
    endsAt: new Date(Date.now() - 5).toISOString(),
  });
}

describe("Pomodoro — pílula compacta na barra de filtros", () => {
  it("exibe pílula ligada ao timer ativo e pausa/retoma o mesmo timer", async () => {
    const harness = createHarness(twoTasks);
    await renderBoard();
    const cardA = cardByTitle("Tarefa A");
    expect(cardByTitle("Tarefa B").querySelector(".task-timer")).toBeNull();
    expect(container?.querySelector(".board-timer-pill")).toBeNull();

    clickButton(cardA, "Iniciar");
    await flush();
    const pill = container?.querySelector(".board-timer-pill");
    expect(pill).not.toBeNull();
    expect(pill?.textContent).toContain("Foco ativo");
    expect(pill?.querySelector(".timer-display")?.textContent).toBe("25:00");
    expect(pill?.classList.contains("pomodoro-hidden-bar")).toBe(false);
    expect(buttonByText(pill as HTMLElement, "Pausar")).toBeDefined();
    expect(buttonByText(pill as HTMLElement, "Zerar")).toBeUndefined();
    expect(cardA.querySelector(".task-timer")?.getAttribute("data-timer-state")).toBe("running");
    expect(cardA.classList.contains("task-card-timer-active")).toBe(true);

    clickButton(pill as HTMLElement, "Pausar");
    await flush();
    expect(harness.state.postCalls.at(-1)).toMatchObject({ action: "pause", taskId: "a" });
    expect(cardA.querySelector(".task-timer")?.getAttribute("data-timer-state")).toBe("paused");
    expect(container?.querySelector(".board-timer-pill")?.textContent).toContain("Foco pausado");
    expect(
      buttonByText(container?.querySelector(".board-timer-pill") as HTMLElement, "Retomar"),
    ).toBeDefined();

    clickButton(container?.querySelector(".board-timer-pill") as HTMLElement, "Retomar");
    await flush();
    expect(harness.state.postCalls.at(-1)).toMatchObject({ action: "resume", taskId: "a" });
    expect(cardA.querySelector(".task-timer")?.getAttribute("data-timer-state")).toBe("running");
  });
});
