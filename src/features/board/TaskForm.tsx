import { useEffect, useRef } from "react";

interface TaskFormProps {
  title: string;
  error: string | null;
  focusRequest: number;
  busy?: boolean;
  onTitleChange: (title: string) => void;
  onSubmit: () => void;
}

const ERROR_ID = "task-title-error";
const HELP_ID = "task-title-help";

export function TaskForm({
  title,
  error,
  focusRequest,
  busy = false,
  onTitleChange,
  onSubmit,
}: TaskFormProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusRequest > 0) {
      inputRef.current?.focus();
    }
  }, [focusRequest]);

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
      <label htmlFor="task-title">Título da tarefa</label>
      <div className="task-form-row">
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
          aria-invalid={error !== null}
          aria-describedby={error !== null ? `${ERROR_ID} ${HELP_ID}` : HELP_ID}
          onChange={(event) => onTitleChange(event.target.value)}
        />
        <button type="submit" className="primary-button" disabled={busy}>
          Criar tarefa
        </button>
      </div>
      {error !== null && (
        <p id={ERROR_ID} className="field-error">
          {error}
        </p>
      )}
      <p id={HELP_ID} className="field-help">
        A nova tarefa entra em Backlog e é sincronizada com sua conta.
      </p>
    </form>
  );
}
