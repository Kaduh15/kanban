import { useEffect, useId, useRef } from "react";
import type { FieldFocusRequest, Priority, TaskFieldErrors } from "./model";
import { TaskForm } from "./TaskForm";

interface CreateTaskDialogProps {
  readonly title: string;
  readonly description: string;
  readonly priority: Priority | null;
  readonly label: string;
  readonly errors: TaskFieldErrors;
  readonly focusRequest: FieldFocusRequest;
  readonly expanded: boolean;
  readonly suggestions: readonly string[];
  readonly busy: boolean;
  readonly error: string | null;
  readonly onTitleChange: (value: string) => void;
  readonly onDescriptionChange: (value: string) => void;
  readonly onPriorityChange: (value: Priority | null) => void;
  readonly onLabelChange: (value: string) => void;
  readonly onToggleDetails: () => void;
  readonly onCancel: () => void;
  readonly onSubmit: () => void;
  readonly onRetry: () => void;
}

export function CreateTaskDialog({
  title,
  description,
  priority,
  label,
  errors,
  focusRequest,
  expanded,
  suggestions,
  busy,
  error,
  onTitleChange,
  onDescriptionChange,
  onPriorityChange,
  onLabelChange,
  onToggleDetails,
  onCancel,
  onSubmit,
  onRetry,
}: CreateTaskDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(
    typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null,
  );
  const id = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          dialog.setAttribute("open", "");
        }
      }
    } else if (!dialog.hasAttribute("open")) {
      dialog.setAttribute("open", "");
    }
    dialog.querySelector<HTMLElement>("#task-title")?.focus();
    return () => {
      if (dialog.hasAttribute("open")) {
        if (typeof dialog.close === "function") {
          try {
            dialog.close();
          } catch {
            dialog.removeAttribute("open");
          }
        } else {
          dialog.removeAttribute("open");
        }
      }
      const opener = openerRef.current;
      if (opener?.isConnected) {
        opener.focus();
      }
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="task-dialog create-task-dialog"
      aria-labelledby={`${id}-heading`}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) {
          onCancel();
        }
      }}
    >
      <div className="task-dialog-form">
        <h2 id={`${id}-heading`}>Nova tarefa</h2>
        {error !== null && (
          <div className="board-alert board-alert-error task-dialog-error" role="alert">
            <p>{error}</p>
            <button type="button" className="retry-button" disabled={busy} onClick={onRetry}>
              Tentar novamente
            </button>
          </div>
        )}
        <TaskForm
          title={title}
          description={description}
          priority={priority}
          label={label}
          errors={errors}
          focusRequest={focusRequest}
          expanded={expanded}
          suggestions={suggestions}
          busy={busy}
          onTitleChange={onTitleChange}
          onDescriptionChange={onDescriptionChange}
          onPriorityChange={onPriorityChange}
          onLabelChange={onLabelChange}
          onToggleDetails={onToggleDetails}
          onCancel={onCancel}
          onSubmit={onSubmit}
        />
      </div>
    </dialog>
  );
}
