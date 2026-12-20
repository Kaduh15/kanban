import type {
  PomodoroAction,
  PomodoroMode,
  PomodoroTimer,
  PomodoroTimerState,
} from "../../api/pomodoro";
import type { Column } from "./model";

export const FOCUS_DURATION_MS = 1_500_000;
export const BREAK_DURATION_MS = 300_000;
export const POMODORO_POLL_MS = 5_000;
export const POMODORO_TICK_MS = 250;
export const POMODORO_CHANNEL_PREFIX = "kanban-pomodoro-v1";

export function durationFor(mode: PomodoroMode): number {
  return mode === "focus" ? FOCUS_DURATION_MS : BREAK_DURATION_MS;
}

export function modeLabel(mode: PomodoroMode): string {
  return mode === "focus" ? "Foco" : "Pausa curta";
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function formatCycles(count: number): string {
  return `${count} ${count === 1 ? "ciclo" : "ciclos"}`;
}

export function remainingMsFor(
  timer: PomodoroTimer,
  serverNow: string,
  baselineMono: number,
  nowMono: number,
): number {
  if (timer.state !== "running" || timer.endsAt === null) {
    return Math.max(0, timer.remainingMs);
  }
  const deadline = Date.parse(timer.endsAt);
  const serverNowMs = Date.parse(serverNow);
  if (!Number.isFinite(deadline) || !Number.isFinite(serverNowMs)) {
    return Math.max(0, timer.remainingMs);
  }
  const elapsed = Math.max(0, nowMono - baselineMono);
  const remaining = deadline - (serverNowMs + elapsed);
  return Math.min(durationFor(timer.mode), Math.max(0, remaining));
}

export interface TimerControl {
  readonly action: PomodoroAction;
  readonly label: string;
  readonly primary: boolean;
}

export function timerControls(timer: PomodoroTimer | undefined): readonly TimerControl[] {
  if (!timer) {
    return [{ action: "startFocus", label: "Iniciar", primary: true }];
  }
  if (timer.state === "running") {
    return [
      { action: "pause", label: "Pausar", primary: true },
      { action: "reset", label: "Zerar", primary: false },
    ];
  }
  if (timer.state === "paused") {
    const atFullDuration = timer.remainingMs >= durationFor(timer.mode);
    return [
      { action: "resume", label: atFullDuration ? "Iniciar" : "Retomar", primary: true },
      { action: "reset", label: "Zerar", primary: false },
    ];
  }
  if (timer.mode === "focus") {
    return [
      { action: "startBreak", label: "Iniciar pausa curta", primary: true },
      { action: "startFocus", label: "Iniciar novo foco", primary: false },
      { action: "reset", label: "Zerar", primary: false },
    ];
  }
  return [
    { action: "startFocus", label: "Iniciar novo foco", primary: true },
    { action: "reset", label: "Zerar", primary: false },
  ];
}

export function timerStateLabel(state: PomodoroTimerState): string {
  if (state === "running") {
    return "em execução";
  }
  if (state === "paused") {
    return "pausado";
  }
  return "concluído";
}

export function describeHiddenTimer(
  timer: PomodoroTimer,
  remainingMs: number,
  title: string,
): string {
  const clock = formatClock(remainingMs);
  if (timer.state === "running") {
    return `Timer ativo oculto pelo filtro: “${title}” · ${modeLabel(timer.mode)} ${clock} · ${formatCycles(timer.focusCycles)}.`;
  }
  if (timer.state === "paused") {
    return `Timer pausado oculto pelo filtro: “${title}” · ${modeLabel(timer.mode)} ${clock} · ${formatCycles(timer.focusCycles)}.`;
  }
  return `Timer concluído oculto pelo filtro: “${title}” · ${modeLabel(timer.mode)} ${clock} · ${formatCycles(timer.focusCycles)}.`;
}

export function finishAlertMessage(
  timer: { readonly mode: PomodoroMode; readonly focusCycles: number },
  title: string,
): string {
  if (timer.mode === "focus") {
    return `Foco concluído em “${title}”. +1 ciclo salvo (${formatCycles(timer.focusCycles)} no total). Inicie a pausa curta no card ou um novo foco.`;
  }
  return `Pausa curta concluída em “${title}”. Inicie um novo foco quando quiser.`;
}

export interface CardTimerPresentation {
  readonly visible: boolean;
  readonly active: boolean;
  readonly statusLabel: string;
  readonly primary: TimerControl | null;
  readonly secondary: readonly TimerControl[];
}

export interface CardTimerContext {
  readonly column: Column;
  readonly cycles: number;
}

export function cardTimerPresentation(
  timer: PomodoroTimer | undefined,
  remainingMs: number,
  context: CardTimerContext,
): CardTimerPresentation {
  const controls = timerControls(timer);
  const inFocusColumn = context.column === "today" || context.column === "doing";
  const hasTimer = timer !== undefined;
  const atFullDuration = timer?.state === "paused" && remainingMs >= durationFor(timer.mode);
  const active =
    timer !== undefined &&
    (timer.state === "running" || (timer.state === "paused" && !atFullDuration));
  // Fora de Hoje/Em andamento só há caixa quando um ciclo em execução ou pausado
  // acompanha o card após movimento manual; sem caixa ociosa nem novo foco.
  const visible =
    inFocusColumn || (hasTimer && (timer.state === "running" || timer.state === "paused"));
  if (!visible) {
    return {
      visible: false,
      active: false,
      statusLabel: "Parado",
      primary: null,
      secondary: [],
    };
  }
  let statusLabel = "Parado";
  if (timer?.state === "running") {
    statusLabel = modeLabel(timer.mode);
  } else if (timer?.state === "paused") {
    statusLabel = atFullDuration ? "Parado" : modeLabel(timer.mode);
  } else if (timer?.state === "finished") {
    statusLabel = timer.mode === "focus" ? "Concluído" : "Pausa concluída";
  }
  const primary = controls.find((control) => control.primary) ?? controls[0] ?? null;
  const secondary = controls.filter((control) => control !== primary);
  return { visible: true, active, statusLabel, primary, secondary };
}
