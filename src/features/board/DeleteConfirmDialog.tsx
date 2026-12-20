import { useEffect, useId, useRef } from "react";
import { COLUMN_LABELS, PRIORITY_LABELS, type Task } from "./model";

interface DeleteConfirmDialogProps {
  task: Task;
  todayCount: number;
  timerActive?: boolean;
  deleting: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
  onRetry: () => void;
}

export function DeleteConfirmDialog({
  task,
  todayCount,
  timerActive = false,
  deleting,
  error,
  onCancel,
  onConfirm,
  onRetry,
}: DeleteConfirmDialogProps) {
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

  const metaParts = [`Coluna atual: ${COLUMN_LABELS[task.column]}`];
  if (task.column === "today") {
    metaParts[0] = `Coluna atual: Hoje (${todayCount}/3)`;
  }
  if (task.priority !== null && task.priority !== undefined) {
    metaParts.push(`Prioridade: ${PRIORITY_LABELS[task.priority]}`);
  }
  if (task.label !== null && task.label !== undefined && task.label.trim().length > 0) {
    metaParts.push(`Etiqueta: #${task.label}`);
  }
  const nextTodayCount = Math.max(todayCount - 1, 0);
  const explanation =
    task.column === "today"
      ? nextTodayCount >= 3
        ? `Esta ação remove a tarefa permanentemente da sua conta após confirmação do servidor. O contador de Hoje cairá de ${todayCount}/3 para ${nextTodayCount}/3; como o resultado ainda é 3 ou mais, novas entradas em Hoje continuarão bloqueadas.`
        : `Esta ação remove a tarefa permanentemente da sua conta após confirmação do servidor. O contador de Hoje cairá de ${todayCount}/3 para ${nextTodayCount}/3 e, como o resultado fica abaixo de 3, uma nova entrada em Hoje será liberada.`
      : "Esta ação remove a tarefa permanentemente da sua conta após confirmação do servidor.";
  const timerExplanation = timerActive
    ? " O timer desta tarefa será encerrado com segurança e não poderá ser retomado."
    : "";

  return (
    <dialog
      ref={dialogRef}
      className="task-dialog delete-dialog"
      aria-labelledby={`${id}-heading`}
      aria-describedby={`${id}-description`}
      onCancel={(event) => {
        event.preventDefault();
        if (!deleting) {
          onCancel();
        }
      }}
    >
      <div className="task-dialog-form">
        <p className="dialog-badge">Confirmação necessária</p>
        <h2 id={`${id}-heading`}>Excluir esta tarefa?</h2>
        <div className="delete-preview">
          <p className="delete-preview-title">“{task.title}”</p>
          <p className="delete-preview-meta">{metaParts.join(" · ")}</p>
        </div>
        <p id={`${id}-description`}>
          {explanation}
          {timerExplanation}
        </p>

        {error !== null && (
          <div className="board-alert board-alert-error task-dialog-error" role="alert">
            <p>{error}</p>
            <button type="button" className="retry-button" disabled={deleting} onClick={onRetry}>
              Tentar novamente
            </button>
          </div>
        )}

        <div className="task-dialog-actions">
          <button type="button" className="secondary-button" disabled={deleting} onClick={onCancel}>
            Cancelar
          </button>
          <button type="button" className="danger-button" disabled={deleting} onClick={onConfirm}>
            {deleting ? "Excluindo…" : "Confirmar exclusão"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
