import type { PomodoroAction, PomodoroTimer } from "../../api/pomodoro";
import { taskFocusCycles, type Task } from "./model";
import { FOCUS_DURATION_MS, formatClock, formatCycles, modeLabel, timerControls } from "./pomodoro";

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
  const controls = timerControls(timer);

  return (
    <div
      className="task-timer"
      data-timer-state={state}
      data-timer-mode={mode}
      data-task-timer={task.id}
    >
      <div className="task-timer-info">
        <span className="timer-mode">{modeLabel(mode)}</span>
        <span className="timer-display">{clock}</span>
        <span className="focus-cycles">{formatCycles(cycles)}</span>
      </div>
      {savingComplete && (
        <p className="timer-saving" role="status">
          Salvando ciclo (+1)…
        </p>
      )}
      <div className="task-timer-actions">
        {controls.map((control) => (
          <button
            key={`${control.action}-${control.label}`}
            type="button"
            className={`timer-action${control.primary ? " timer-action-primary" : ""}`}
            disabled={busy}
            onClick={() => onAction(control.action, task.id)}
          >
            {control.label}
          </button>
        ))}
      </div>
    </div>
  );
}
