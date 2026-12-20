import { useEffect, useId, useRef, useState } from "react";
import type { FieldFocusRequest, Task, TaskDetails, TaskDraft, TaskFieldErrors } from "./model";
import { TITLE_REQUIRED_SAVE, taskDraftFromTask, validateTaskDraft } from "./model";
import { OptionalFields } from "./OptionalFields";

interface TaskEditorDialogProps {
  task: Task;
  suggestions: readonly string[];
  saving: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: (details: TaskDetails) => void;
  onRetry: () => void;
}

export function TaskEditorDialog({
  task,
  suggestions,
  saving,
  error,
  onCancel,
  onSubmit,
  onRetry,
}: TaskEditorDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLElement | null>(
    typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null,
  );
  const id = useId();
  const titleId = `${id}-title`;
  const titleErrorId = `${id}-title-error`;
  const [draft, setDraft] = useState<TaskDraft>(() => taskDraftFromTask(task));
  const [errors, setErrors] = useState<TaskFieldErrors>({});
  const [focusRequest, setFocusRequest] = useState<FieldFocusRequest>({
    field: "title",
    nonce: 1,
  });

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
      if (opener !== null && opener.isConnected) {
        opener.focus();
      }
    };
  }, []);

  useEffect(() => {
    if (focusRequest.field === "title") {
      titleRef.current?.focus();
    }
  }, [focusRequest]);

  const focusField = (field: FieldFocusRequest["field"]) => {
    setFocusRequest((previous) => ({ field, nonce: previous.nonce + 1 }));
  };

  const updateDraft = (next: Partial<TaskDraft>) => {
    setDraft((previous) => ({ ...previous, ...next }));
    setErrors({});
  };

  const handleSubmit = () => {
    if (saving) {
      return;
    }
    const validated = validateTaskDraft(draft, TITLE_REQUIRED_SAVE);
    if (!validated.ok) {
      setErrors(validated.errors);
      focusField(validated.firstField);
      return;
    }
    setErrors({});
    onSubmit(validated.details);
  };

  return (
    <dialog
      ref={dialogRef}
      className="task-dialog"
      aria-labelledby={`${id}-heading`}
      aria-describedby={`${id}-description`}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) {
          onCancel();
        }
      }}
    >
      <form
        className="task-dialog-form"
        noValidate
        aria-busy={saving || undefined}
        onSubmit={(event) => {
          event.preventDefault();
          handleSubmit();
        }}
      >
        <h2 id={`${id}-heading`}>Editar tarefa</h2>
        <p id={`${id}-description`} className="field-help">
          Campos opcionais podem ficar em branco. Título é obrigatório.
        </p>

        {error !== null && (
          <div className="board-alert board-alert-error task-dialog-error" role="alert">
            <p>{error}</p>
            <button type="button" className="retry-button" disabled={saving} onClick={onRetry}>
              Tentar novamente
            </button>
          </div>
        )}

        <div className="field-group">
          <label htmlFor={titleId}>Título *</label>
          <input
            ref={titleRef}
            id={titleId}
            name="title"
            type="text"
            value={draft.title}
            required
            autoComplete="off"
            disabled={saving}
            aria-required="true"
            aria-invalid={errors.title !== undefined}
            aria-describedby={errors.title !== undefined ? titleErrorId : undefined}
            onChange={(event) => updateDraft({ title: event.target.value })}
          />
          {errors.title !== undefined && (
            <p id={titleErrorId} className="field-error">
              {errors.title}
            </p>
          )}
        </div>

        <OptionalFields
          idPrefix={`${id}-fields`}
          description={draft.description}
          priority={draft.priority}
          label={draft.label}
          errors={errors}
          focusRequest={focusRequest}
          suggestions={suggestions}
          disabled={saving}
          onDescriptionChange={(value) => updateDraft({ description: value })}
          onPriorityChange={(value) => updateDraft({ priority: value })}
          onLabelChange={(value) => updateDraft({ label: value })}
        />

        <div className="task-dialog-actions">
          <button type="button" className="secondary-button" disabled={saving} onClick={onCancel}>
            Cancelar
          </button>
          <button type="submit" className="primary-button" disabled={saving}>
            {saving ? "Salvando…" : "Salvar tarefa"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
