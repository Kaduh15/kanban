import { useEffect, useRef } from "react";
import type { FieldFocusRequest, Priority, TaskFieldErrors } from "./model";
import { OptionalFields } from "./OptionalFields";

interface TaskFormProps {
  title: string;
  description: string;
  priority: Priority | null;
  label: string;
  errors: TaskFieldErrors;
  focusRequest: FieldFocusRequest;
  expanded: boolean;
  suggestions: readonly string[];
  busy?: boolean;
  onTitleChange: (title: string) => void;
  onDescriptionChange: (description: string) => void;
  onPriorityChange: (priority: Priority | null) => void;
  onLabelChange: (label: string) => void;
  onToggleDetails: () => void;
  onSubmit: () => void;
  onCancel?: () => void;
}

const ERROR_ID = "task-title-error";
const DETAILS_ID = "task-details-fields";

export function TaskForm({
  title,
  description,
  priority,
  label,
  errors,
  focusRequest,
  expanded,
  suggestions,
  busy = false,
  onTitleChange,
  onDescriptionChange,
  onPriorityChange,
  onLabelChange,
  onToggleDetails,
  onSubmit,
  onCancel,
}: TaskFormProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusRequest.nonce > 0 && focusRequest.field === "title") {
      inputRef.current?.focus();
    }
  }, [focusRequest]);

  const titleError = errors.title;

  return (
    <form
      className="task-form"
      noValidate
      aria-busy={busy || undefined}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="field-group">
        <label htmlFor="task-title">Título da tarefa</label>
        <input
          ref={inputRef}
          id="task-title"
          name="title"
          type="text"
          value={title}
          placeholder="Ex.: Revisar orçamento mensal"
          required
          autoComplete="off"
          disabled={busy}
          aria-invalid={titleError !== undefined}
          aria-describedby={titleError !== undefined ? ERROR_ID : undefined}
          onChange={(event) => onTitleChange(event.target.value)}
        />
        {titleError !== undefined && (
          <p id={ERROR_ID} className="field-error">
            {titleError}
          </p>
        )}
      </div>
      <button
        type="button"
        className="secondary-button details-toggle"
        aria-expanded={expanded}
        aria-controls={DETAILS_ID}
        disabled={busy}
        onClick={onToggleDetails}
      >
        {expanded ? "− Menos detalhes" : "+ Mais detalhes"}
      </button>
      <div id={DETAILS_ID} hidden={!expanded}>
        {expanded && (
          <OptionalFields
            idPrefix="create-task"
            description={description}
            priority={priority}
            label={label}
            errors={errors}
            focusRequest={focusRequest}
            suggestions={suggestions}
            disabled={busy}
            onDescriptionChange={onDescriptionChange}
            onPriorityChange={onPriorityChange}
            onLabelChange={onLabelChange}
          />
        )}
      </div>
      <div className="task-dialog-actions">
        {onCancel !== undefined && (
          <button type="button" className="secondary-button" disabled={busy} onClick={onCancel}>
            Cancelar
          </button>
        )}
        <button type="submit" className="primary-button" disabled={busy}>
          Criar tarefa
        </button>
      </div>
    </form>
  );
}
