import { useEffect, useRef } from "react";
import type { PomodoroAction, PomodoroTimer } from "../../api/pomodoro";
import { CardTimer } from "./CardTimer";
import { MoveMenu } from "./MoveMenu";
import { type Column, PRIORITY_LABELS, type Task } from "./model";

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

  useEffect(() => {
    if (focusRequest > 0) {
      cardRef.current?.focus();
      cardRef.current?.scrollIntoView?.({ block: "nearest" });
    }
  }, [focusRequest]);

  return (
    <li
      ref={cardRef}
      className={`task-card${dragging ? " task-card-dragging" : ""}`}
      data-task-id={task.id}
      tabIndex={-1}
    >
      <div className="task-card-main">
        <span
          className="drag-handle"
          draggable={!busy}
          aria-disabled={busy || undefined}
          role="img"
          aria-label={`Arrastar tarefa: ${task.title}`}
          title="Arraste para mover"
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
          <span aria-hidden="true">⋮⋮</span>
        </span>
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
        <div className="task-actions-secondary">
          <button
            type="button"
            className="card-action edit-task"
            disabled={busy}
            onClick={() => onEdit(task.id)}
          >
            Editar
          </button>
          <button
            type="button"
            className="card-action delete-task"
            disabled={busy}
            onClick={() => onDelete(task.id)}
          >
            Excluir
          </button>
        </div>
      </div>
    </li>
  );
}
