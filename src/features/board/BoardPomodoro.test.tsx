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
    failAfterCommit: { status: number; code: string; message: string } | null;
    pomodoroGetError: { status: number; code: string; message: string } | null;
    postGate: { action: PomodoroAction; gate: ReturnType<typeof deferred<void>> } | null;
    operations: Map<string, { requestHash: string; pausedTaskId?: string }>;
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
    failAfterCommit: null,
    pomodoroGetError: null,
    postGate: null,
    operations: new Map(),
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
      const task = state.tasks.find((item) => item.id === taskId);
      if (!task) {
        return { status: 404, body: errorBody("TASK_NOT_FOUND", "Tarefa não encontrada.") };
      }
      if (task.column !== "today" && task.column !== "doing") {
        return { status: 409, body: errorBody("TIMER_STALE", "O timer mudou.") };
      }
      if (task.column === "today") {
        state.tasks = [
          ...state.tasks.filter((item) => item.id !== taskId),
          { ...task, column: "doing" },
        ];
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
    const withPaused = pausedTaskId === undefined ? next : { ...next, pausedTaskId };
    if (action !== "startFocus") {
      return { status: 200, body: withPaused };
    }
    const current = state.tasks.find((item) => item.id === taskId) ?? null;
    return {
      status: 200,
      body: {
        ...withPaused,
        task: current === null ? null : { ...current, focusCycles: current.focusCycles ?? 0 },
      },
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
      const requestHash = JSON.stringify({
        kind: "pomodoro",
        taskId: intent.taskId,
        revision: intent.revision,
        action: intent.action,
      });
      const replay = (receipt: { pausedTaskId?: string }) => {
        const current = snapshot();
        const withPaused =
          receipt.pausedTaskId === undefined
            ? current
            : { ...current, pausedTaskId: receipt.pausedTaskId };
        if (intent.action !== "startFocus") {
          return withPaused;
        }
        const task = state.tasks.find((item) => item.id === intent.taskId) ?? null;
        return {
          ...withPaused,
          task: task === null ? null : { ...task, focusCycles: task.focusCycles ?? 0 },
        };
      };
      const previous = state.operations.get(intent.operationId);
      if (previous) {
        if (previous.requestHash !== requestHash) {
          return jsonResponse(
            errorBody("OPERATION_CONFLICT", "Esta operação já foi usada com outros dados."),
            409,
          );
        }
        return jsonResponse(replay(previous), 200);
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
      if (result.status === 200) {
        const body = result.body as { pausedTaskId?: string };
        state.operations.set(intent.operationId, {
          requestHash,
          ...(body.pausedTaskId === undefined ? {} : { pausedTaskId: body.pausedTaskId }),
        });
        if (state.failAfterCommit !== null) {
          const failure = state.failAfterCommit;
          state.failAfterCommit = null;
          return jsonResponse(errorBody(failure.code, failure.message), failure.status);
        }
      }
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

function columnOf(title: string): string | null {
  return cardByTitle(title).closest("section")?.getAttribute("data-column") ?? null;
}

function columnTitles(column: string): string[] {
  return [
    ...(container?.querySelectorAll<HTMLElement>(`section[data-column="${column}"] .task-title`) ??
      []),
  ].map((item) => item.textContent ?? "");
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
  if (text === "Mais ações") {
    const trigger = scope.querySelector<HTMLButtonElement>('button[aria-label="Mais ações"]');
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
    clickButton(cardByTitle("Tarefa A"), "Iniciar");
    await flush();
    expect(harness.state.postCalls[0]).toMatchObject({
      taskId: "a",
      revision: "0",
      action: "startFocus",
    });
    expect(harness.state.postCalls[0]?.operationId).toMatch(
      /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/iu,
    );
    // Iniciar em Hoje move o card para Em andamento e mantém o timer compacto ativo.
    const card = cardByTitle("Tarefa A");
    expect(card.closest("section")?.getAttribute("data-column")).toBe("doing");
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
    const harness = createHarness([
      { id: "a", title: "Tarefa A", column: "today" },
      { id: "b", title: "Tarefa B", column: "doing" },
    ]);
    await renderBoard();
    const cardB = cardByTitle("Tarefa B");

    clickButton(cardByTitle("Tarefa A"), "Iniciar");
    await flush();
    let cardA = cardByTitle("Tarefa A");
    expect(cardA.closest("section")?.getAttribute("data-column")).toBe("doing");
    harness.setRunning("a", 45_000);
    // Atualiza o snapshot local de A para 45 s restantes via leitura de foco.
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush();
    cardA = cardByTitle("Tarefa A");
    expect(cardA.querySelector(".timer-display")?.textContent).toBe("00:45");

    clickButton(cardB, "Iniciar");
    await flush();
    const notice = container?.querySelector(".pomodoro-notice");
    expect(notice?.textContent).toContain(
      "A tarefa “Tarefa A” foi pausada para manter um timer ativo por vez.",
    );
    cardA = cardByTitle("Tarefa A");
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

  it("iniciar em Hoje só move para Em andamento após a resposta, libera vaga em 3/3 e foca o destino", async () => {
    const harness = createHarness([
      { id: "t1", title: "Hoje 1", column: "today" },
      { id: "t2", title: "Hoje 2", column: "today" },
      { id: "t3", title: "Hoje 3", column: "today" },
      { id: "d1", title: "Já em andamento", column: "doing" },
    ]);
    const gate = deferred<void>();
    harness.state.postGate = { action: "startFocus", gate };
    await renderBoard();
    const counter = container?.querySelector(".today-counter");
    expect(counter?.textContent).toBe("3/3");
    expect(columnOf("Hoje 3")).toBe("today");

    clickButton(cardByTitle("Hoje 3"), "Iniciar");
    await flush();
    expect(harness.state.postCalls.map((call) => call.action)).toEqual(["startFocus"]);
    // Sem movimento antecipado enquanto o servidor não confirma.
    expect(columnOf("Hoje 3")).toBe("today");
    expect(counter?.textContent).toBe("3/3");
    expect(harness.state.tasks.find((task) => task.id === "t3")?.column).toBe("today");

    await act(async () => {
      gate.resolve();
    });
    await flush(12);
    expect(columnOf("Hoje 3")).toBe("doing");
    expect(container?.querySelector(".today-counter")?.textContent).toBe("2/3");
    expect(container?.querySelector(".today-counter")?.getAttribute("data-limit-state")).toBe(
      "neutral",
    );
    expect(columnTitles("doing")).toEqual(["Já em andamento", "Hoje 3"]);
    const moved = cardByTitle("Hoje 3");
    expect(moved.querySelector(".task-timer")?.getAttribute("data-timer-state")).toBe("running");
    expect(moved.classList.contains("task-card-timer-active")).toBe(true);
    expect(document.activeElement?.getAttribute("data-task-id")).toBe("t3");
    expect(harness.state.taskGetCalls).toBeGreaterThanOrEqual(2);
    expect(harness.state.getCalls).toBeGreaterThanOrEqual(2);
  });

  it("iniciar em Em andamento preserva a posição, e pausar, zerar e concluir não mudam a coluna", async () => {
    const harness = createHarness([
      { id: "d1", title: "Andamento 1", column: "doing" },
      { id: "d2", title: "Andamento 2", column: "doing" },
    ]);
    await renderBoard();
    expect(columnTitles("doing")).toEqual(["Andamento 1", "Andamento 2"]);
    clickButton(cardByTitle("Andamento 1"), "Iniciar");
    await flush(10);
    expect(columnTitles("doing")).toEqual(["Andamento 1", "Andamento 2"]);
    expect(columnOf("Andamento 1")).toBe("doing");

    clickButton(cardByTitle("Andamento 1"), "Pausar");
    await flush(10);
    expect(columnOf("Andamento 1")).toBe("doing");
    expect(
      cardByTitle("Andamento 1").querySelector(".task-timer")?.getAttribute("data-timer-state"),
    ).toBe("paused");

    clickButton(cardByTitle("Andamento 1"), "Zerar");
    await flush(10);
    expect(columnOf("Andamento 1")).toBe("doing");
    expect(cardByTitle("Andamento 1").querySelector(".timer-display")?.textContent).toBe("25:00");

    clickButton(cardByTitle("Andamento 1"), "Iniciar");
    await flush(10);
    expect(columnOf("Andamento 1")).toBe("doing");
    stateSetOverdue(harness, "d1");
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush(14);
    expect(harness.state.timers.get("d1")?.state).toBe("finished");
    expect(columnOf("Andamento 1")).toBe("doing");
    expect(cardByTitle("Andamento 1").querySelector(".focus-cycles")?.textContent).toBe("1 ciclo");
  });

  it("Backlog e Concluído ficam sem caixa ociosa e sem novo foco; timer ativo movido à mão não fica órfão", async () => {
    const harness = createHarness([
      { id: "b1", title: "Backlog limpo", column: "backlog" },
      { id: "x1", title: "Concluído limpo", column: "done", focusCycles: 2 },
      { id: "t1", title: "Hoje ativo", column: "today" },
    ]);
    await renderBoard();
    const backlog = cardByTitle("Backlog limpo");
    expect(backlog.querySelector(".task-timer")).toBeNull();
    clickButton(backlog, "Mais ações");
    await flush();
    expect(
      [...backlog.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent),
    ).toEqual(["Editar", "Excluir"]);
    expect(cardByTitle("Concluído limpo").querySelector(".task-timer")).toBeNull();

    clickButton(cardByTitle("Hoje ativo"), "Iniciar");
    await flush(10);
    expect(columnOf("Hoje ativo")).toBe("doing");
    // Movimento manual para Backlog: o ciclo em execução continua controlável.
    harness.state.tasks = harness.state.tasks.map((task) =>
      task.id === "t1" ? { ...task, column: "backlog" } : task,
    );
    harness.state.revision += 1n;
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush(12);
    expect(columnOf("Hoje ativo")).toBe("backlog");
    const moved = cardByTitle("Hoje ativo");
    expect(moved.querySelector(".task-timer")?.getAttribute("data-timer-state")).toBe("running");
    clickButton(moved, "Pausar");
    await flush(10);
    expect(
      cardByTitle("Hoje ativo").querySelector(".task-timer")?.getAttribute("data-timer-state"),
    ).toBe("paused");
    expect(columnOf("Hoje ativo")).toBe("backlog");
    // Ao concluir o ciclo fora de Hoje/Em andamento, some a caixa ociosa e não há novo foco.
    clickButton(cardByTitle("Hoje ativo"), "Retomar");
    await flush(10);
    expect(
      cardByTitle("Hoje ativo").querySelector(".task-timer")?.getAttribute("data-timer-state"),
    ).toBe("running");
    stateSetOverdue(harness, "t1");
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush(14);
    expect(harness.state.timers.get("t1")?.state).toBe("finished");
    expect(cardByTitle("Hoje ativo").querySelector(".task-timer")).toBeNull();
    clickButton(cardByTitle("Hoje ativo"), "Mais ações");
    await flush();
    expect(
      [...cardByTitle("Hoje ativo").querySelectorAll('[role="menuitem"]')].map(
        (item) => item.textContent,
      ),
    ).toEqual(["Editar", "Excluir"]);
  });

  it("falha incerta ao iniciar avisa, reconcilia quadro e timer e reutiliza operationId no retry após movimento manual", async () => {
    const harness = createHarness([{ id: "t1", title: "Foco incerto", column: "today" }]);
    harness.state.failAfterCommit = { status: 503, code: "UNAVAILABLE", message: "Indisponível." };
    await renderBoard();
    clickButton(cardByTitle("Foco incerto"), "Iniciar");
    await flush(16);
    const error = container?.querySelector(".pomodoro-error");
    expect(error?.getAttribute("role")).toBe("alert");
    expect(error?.textContent).toContain("Não foi possível iniciar o foco.");
    expect(error?.textContent).toContain("O quadro e o timer foram atualizados com o servidor.");
    // O servidor confirmou antes da resposta se perder: a reconciliação já mostra o destino.
    expect(columnOf("Foco incerto")).toBe("doing");
    expect(
      cardByTitle("Foco incerto").querySelector(".task-timer")?.getAttribute("data-timer-state"),
    ).toBe("running");
    expect(harness.state.postCalls).toHaveLength(1);
    const originalEndsAt = harness.state.timers.get("t1")?.endsAt;

    // Outro aparelho move o card para Concluído antes do retry: o replay aplica a tarefa
    // atual projetada da base, sem desfazer o movimento manual nem reiniciar o relógio.
    harness.state.tasks = harness.state.tasks.map((task) =>
      task.id === "t1" ? { ...task, column: "done" } : task,
    );
    clickButton(container as HTMLElement, "Tentar novamente");
    await flush(14);
    expect(harness.state.postCalls).toHaveLength(2);
    expect(harness.state.postCalls[1]?.operationId).toBe(harness.state.postCalls[0]?.operationId);
    expect(harness.state.postCalls[1]?.action).toBe("startFocus");
    expect(columnOf("Foco incerto")).toBe("done");
    expect(harness.state.timers.get("t1")?.endsAt).toBe(originalEndsAt);
    expect(container?.querySelector(".pomodoro-error")).toBeNull();
  });

  it("TIMER_STALE ao iniciar reconcilia o quadro quando o card saiu de Hoje/Em andamento", async () => {
    const harness = createHarness([{ id: "t1", title: "Foco antigo", column: "today" }]);
    await renderBoard();
    harness.state.tasks = harness.state.tasks.map((task) =>
      task.id === "t1" ? { ...task, column: "backlog" } : task,
    );
    harness.state.failNextPost = { status: 409, code: "TIMER_STALE", message: "Mudou." };
    clickButton(cardByTitle("Foco antigo"), "Iniciar");
    await flush(14);
    expect(container?.querySelector(".pomodoro-notice")?.textContent).toContain(
      "O timer mudou em outro aparelho. O estado foi atualizado.",
    );
    expect(columnOf("Foco antigo")).toBe("backlog");
    expect(cardByTitle("Foco antigo").querySelector(".task-timer")).toBeNull();
    expect(harness.state.timers.size).toBe(0);
    expect(harness.state.taskGetCalls).toBeGreaterThanOrEqual(2);
    expect(harness.state.getCalls).toBeGreaterThanOrEqual(2);
  });

  it("replay de startFocus com tarefa excluída não ressuscita o card nem o timer", async () => {
    const harness = createHarness([{ id: "t1", title: "Some depois", column: "today" }]);
    harness.state.failAfterCommit = { status: 503, code: "UNAVAILABLE", message: "Indisponível." };
    await renderBoard();
    clickButton(cardByTitle("Some depois"), "Iniciar");
    await flush(16);
    expect(columnOf("Some depois")).toBe("doing");
    // Exclusão em outro aparelho remove tarefa e timer e incrementa a revisão.
    harness.state.tasks = [];
    harness.state.timers.clear();
    harness.state.revision += 1n;
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush(14);
    expect(container?.querySelector('[data-task-id="t1"]')).toBeNull();
    clickButton(container as HTMLElement, "Tentar novamente");
    await flush(14);
    expect(container?.querySelector('[data-task-id="t1"]')).toBeNull();
    expect(harness.state.timers.size).toBe(0);
    expect(harness.state.postCalls).toHaveLength(2);
    expect(harness.state.postCalls[1]?.operationId).toBe(harness.state.postCalls[0]?.operationId);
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
    expect(cardByTitle("Tarefa B").querySelector(".task-timer")).toBeNull();
    expect(container?.querySelector(".board-timer-pill")).toBeNull();

    clickButton(cardByTitle("Tarefa A"), "Iniciar");
    await flush();
    const cardA = cardByTitle("Tarefa A");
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
