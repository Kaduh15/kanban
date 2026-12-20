import { useEffect, useRef } from "react";
import type { PomodoroAction, PomodoroTimer } from "../../api/pomodoro";
import { CardMenu, type CardMenuItem } from "./CardMenu";
import { CardTimer } from "./CardTimer";
import { MoveMenu } from "./MoveMenu";
import { type Column, PRIORITY_LABELS, type Task, taskFocusCycles } from "./model";
import { cardTimerPresentation, FOCUS_DURATION_MS } from "./pomodoro";

export const TASK_DRAG_TYPE = "application/x-kanban-task-id";

interface CardProps {
  task: Task;
  todayCount: number;
  menuOpen: boolean;
  dragging: boolean;
  busy?: boolean;
  timer?: PomodoroTimer;
  remainingMs?: number;
  timerBusy?: boolean;
  savingComplete?: boolean;
  focusRequest: number;
  onTimerAction?: (action: PomodoroAction, taskId: string) => void;
  onOpenMenu: (id: string) => void;
  onCloseMenu: () => void;
  onMove: (id: string, column: Column) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
}

export function Card({
  task,
  todayCount,
  menuOpen,
  dragging,
  busy = false,
  timer,
  remainingMs,
  timerBusy = false,
  savingComplete = false,
  focusRequest,
  onTimerAction,
  onOpenMenu,
  onCloseMenu,
  onMove,
  onEdit,
  onDelete,
  onDragStart,
  onDragEnd,
}: CardProps) {
  const cardRef = useRef<HTMLLIElement>(null);
  const description = task.description ?? null;
  const priority = task.priority ?? null;
  const label = task.label ?? null;
  const cycles = timer?.focusCycles ?? taskFocusCycles(task);
  const timerPresentation = cardTimerPresentation(timer, remainingMs ?? FOCUS_DURATION_MS, {
    inToday: task.column === "today",
    cycles,
  });

  useEffect(() => {
    if (focusRequest > 0) {
      cardRef.current?.focus();
    }
  }, [focusRequest]);

  const menuItems: readonly CardMenuItem[] = [
    ...timerPresentation.secondary.map((control) => ({
      key: `${control.action}-${control.label}`,
      label: control.label,
      action: () => onTimerAction?.(control.action, task.id),
    })),
    { key: "edit", label: "Editar", action: () => onEdit(task.id) },
    { key: "delete", label: "Excluir", action: () => onDelete(task.id), danger: true },
  ];

  return (
    <li
      ref={cardRef}
      className={`task-card${dragging ? " task-card-dragging" : ""}${
        timerPresentation.active ? " task-card-timer-active" : ""
      }`}
      data-task-id={task.id}
      data-timer-active={timerPresentation.active ? "true" : undefined}
      tabIndex={-1}
      draggable={!busy}
      aria-disabled={busy || undefined}
      onDragStart={(event) => {
        if (busy) {
          event.preventDefault();
          return;
        }
        event.dataTransfer.setData(TASK_DRAG_TYPE, task.id);
        event.dataTransfer.setData("text/plain", task.id);
        event.dataTransfer.effectAllowed = "move";
        onDragStart(task.id);
      }}
      onDragEnd={onDragEnd}
    >
      <div className="task-card-main" title="Arraste para mover">
        <div className="task-card-content">
          <p className="task-title">{task.title}</p>
          {description !== null && description.trim().length > 0 && (
            <p className="task-description">{description}</p>
          )}
          {(priority !== null || (label !== null && label.trim().length > 0)) && (
            <div className="task-meta">
              {priority !== null && (
                <span className={`task-priority task-priority-${priority}`}>
                  {PRIORITY_LABELS[priority]}
                </span>
              )}
              {label !== null && label.trim().length > 0 && (
                <span className="task-label">#{label}</span>
              )}
            </div>
          )}
        </div>
      </div>
      <CardTimer
        task={task}
        timer={timer}
        remainingMs={remainingMs}
        busy={timerBusy}
        savingComplete={savingComplete}
        onAction={(action, taskId) => onTimerAction?.(action, taskId)}
      />
      <div className="task-card-actions">
        <MoveMenu
          currentColumn={task.column}
          todayCount={todayCount}
          open={menuOpen}
          disabled={busy}
          onOpen={() => onOpenMenu(task.id)}
          onClose={onCloseMenu}
          onMove={(column) => onMove(task.id, column)}
        />
        <CardMenu taskTitle={task.title} items={menuItems} disabled={busy} />
      </div>
    </li>
  );
}
