import type { PomodoroAction, PomodoroTimer } from "../../api/pomodoro";
import { type Task, taskFocusCycles } from "./model";
import { cardTimerPresentation, FOCUS_DURATION_MS, formatClock, formatCycles } from "./pomodoro";

interface CardTimerProps {
  task: Task;
  timer?: PomodoroTimer;
  remainingMs?: number;
  busy?: boolean;
  savingComplete?: boolean;
  onAction: (action: PomodoroAction, taskId: string) => void;
}

export function CardTimer({
  task,
  timer,
  remainingMs = FOCUS_DURATION_MS,
  busy = false,
  savingComplete = false,
  onAction,
}: CardTimerProps) {
  const mode = timer?.mode ?? "focus";
  const state = timer?.state ?? "idle";
  const clock = formatClock(remainingMs);
  const cycles = timer?.focusCycles ?? taskFocusCycles(task);
  const presentation = cardTimerPresentation(timer, remainingMs, {
    inToday: task.column === "today",
    cycles,
  });

  if (!presentation.visible || presentation.primary === null) {
    return null;
  }

  return (
    <div
      className="task-timer"
      data-timer-state={state}
      data-timer-mode={mode}
      data-task-timer={task.id}
    >
      <div className="task-timer-info">
        <span className="timer-display">{clock}</span>
        <span className="timer-mode">{presentation.statusLabel}</span>
        <span className="focus-cycles">{formatCycles(cycles)}</span>
      </div>
      {savingComplete && (
        <p className="timer-saving" role="status">
          Salvando ciclo (+1)…
        </p>
      )}
      <div className="task-timer-actions">
        <button
          type="button"
          className="timer-action timer-action-primary"
          disabled={busy}
          onClick={() => onAction(presentation.primary?.action ?? "startFocus", task.id)}
        >
          {presentation.primary.label}
        </button>
      </div>
    </div>
  );
}
