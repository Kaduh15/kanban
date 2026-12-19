import { useEffect, useRef } from "react";
import type { Column, Task } from "./model";
import { MoveMenu } from "./MoveMenu";

export const TASK_DRAG_TYPE = "application/x-kanban-task-id";

interface CardProps {
  task: Task;
  menuOpen: boolean;
  dragging: boolean;
  busy?: boolean;
  focusRequest: number;
  onOpenMenu: (id: string) => void;
  onCloseMenu: () => void;
  onMove: (id: string, column: Column) => void;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
}

export function Card({
  task,
  menuOpen,
  dragging,
  busy = false,
  focusRequest,
  onOpenMenu,
  onCloseMenu,
  onMove,
  onDragStart,
  onDragEnd,
}: CardProps) {
  const cardRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (focusRequest > 0) {
      cardRef.current?.focus();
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
        <p className="task-title">{task.title}</p>
      </div>
      <MoveMenu
        currentColumn={task.column}
        open={menuOpen}
        disabled={busy}
        onOpen={() => onOpenMenu(task.id)}
        onClose={onCloseMenu}
        onMove={(column) => onMove(task.id, column)}
      />
    </li>
  );
}
