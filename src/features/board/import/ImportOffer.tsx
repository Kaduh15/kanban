import { useCallback, useEffect, useRef, useState } from "react";
import { createOperationId, importTasks } from "../../../api/tasks";
import { STORAGE_KEY } from "../storage";
import { formatImportSummary, type LegacyBatch, readLegacyBatch } from "./legacy";
import {
  clearImportOperation,
  declineImportInSession,
  getImportOperation,
  isImportDeclinedInSession,
  markImportOperationConfirmed,
  savePendingImportOperation,
  type ImportOperationRecord,
} from "./storage";

const OFFER_TITLE = "Encontramos tarefas antigas neste navegador";
const IMPORT_ERROR = "Não foi possível importar as tarefas antigas. Nada foi apagado.";
const IMPORT_ERROR_HELP =
  "As tarefas antigas continuam salvas neste navegador. Você pode tentar novamente ou continuar sem importar.";
const CLEANUP_REMOVE_ERROR =
  "As tarefas foram importadas, mas não foi possível remover a cópia local deste navegador. Ela não será importada novamente.";
const CLEANUP_CHANGED_ERROR =
  "As tarefas foram importadas, mas a cópia local foi mantida porque o conteúdo mudou neste navegador. Ela não será importada novamente.";
const OFFER_HELP =
  "Importar copia as tarefas para sua conta e remove a cópia local após o sucesso. “Agora não” mantém tudo como está.";

type ImportView =
  | { readonly kind: "offer"; readonly batch: LegacyBatch }
  | { readonly kind: "importing"; readonly batch: LegacyBatch }
  | { readonly kind: "error"; readonly batch: LegacyBatch }
  | {
      readonly kind: "success";
      readonly batch: LegacyBatch;
      readonly imported: number;
      readonly cleanupWarning: string | null;
    }
  | {
      readonly kind: "cleanup-error";
      readonly batch: LegacyBatch;
      readonly imported: number;
    };

interface ImportOfferProps {
  readonly userId: string;
  readonly onImported?: () => void;
  readonly onSessionExpired?: () => void;
}

function offerDescription(total: number): string {
  const countLabel = total === 1 ? "Existe 1 tarefa salva" : `Existem ${total} tarefas salvas`;
  return `${countLabel} localmente neste navegador, da versão anterior sem login. Importe para sua conta só se quiser.`;
}

function successMessage(imported: number): string {
  return imported === 1
    ? "1 tarefa importada e sincronizada com sua conta."
    : `${imported} tarefas importadas e sincronizadas com sua conta.`;
}

function resolveInitialView(userId: string): ImportView | null {
  const batch = readLegacyBatch();
  if (batch === null) {
    return null;
  }
  if (isImportDeclinedInSession(userId)) {
    return null;
  }
  const record = getImportOperation(userId);
  if (record?.confirmed !== undefined && record.batchHash === batch.hash) {
    return { kind: "cleanup-error", batch, imported: record.confirmed.imported };
  }
  return { kind: "offer", batch };
}

export function ImportOffer({ userId, onImported, onSessionExpired }: ImportOfferProps) {
  const [view, setView] = useState<ImportView | null>(() => resolveInitialView(userId));
  const dialogRef = useRef<HTMLDialogElement>(null);
  const busyRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const onSessionExpiredRef = useRef(onSessionExpired);
  const onImportedRef = useRef(onImported);
  onSessionExpiredRef.current = onSessionExpired;
  onImportedRef.current = onImported;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  const open = view !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open) {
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
    } else if (dialog.hasAttribute("open")) {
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
  }, [open]);

  const viewKind = view?.kind ?? null;

  useEffect(() => {
    if (viewKind === null) {
      return;
    }
    dialogRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, [viewKind]);

  const handleDecline = useCallback(() => {
    if (busyRef.current) {
      return;
    }
    declineImportInSession(userId);
    setView(null);
  }, [userId]);

  const handleImport = useCallback(
    async (batch: LegacyBatch) => {
      if (busyRef.current) {
        return;
      }
      busyRef.current = true;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setView({ kind: "importing", batch });

      const current = readLegacyBatch();
      if (current === null) {
        busyRef.current = false;
        if (mountedRef.current) {
          setView(null);
        }
        return;
      }
      if (current.hash !== batch.hash) {
        busyRef.current = false;
        if (mountedRef.current) {
          setView({ kind: "offer", batch: current });
        }
        return;
      }

      const existing = getImportOperation(userId);
      if (
        existing !== null &&
        existing.batchHash === current.hash &&
        existing.confirmed !== undefined
      ) {
        busyRef.current = false;
        if (mountedRef.current) {
          setView({
            kind: "cleanup-error",
            batch: current,
            imported: existing.confirmed.imported,
          });
          onImportedRef.current?.();
        }
        return;
      }
      let record: ImportOperationRecord;
      if (
        existing !== null &&
        existing.batchHash === current.hash &&
        existing.confirmed === undefined
      ) {
        record = existing;
      } else {
        record = {
          batchHash: current.hash,
          operationId: createOperationId(),
          summary: current.summary,
        };
        if (!savePendingImportOperation(userId, record)) {
          busyRef.current = false;
          if (mountedRef.current) {
            setView({ kind: "error", batch: current });
          }
          return;
        }
      }

      const result = await importTasks(
        {
          operationId: record.operationId,
          tasks: current.tasks.map(({ id, title, column }) => ({ id, title, column })),
        },
        controller.signal,
      );

      if (!mountedRef.current || controller.signal.aborted) {
        busyRef.current = false;
        return;
      }
      busyRef.current = false;

      if (result.ok) {
        const imported = result.data.imported;
        markImportOperationConfirmed(userId, { ...record, confirmed: { imported } });
        let cleanupWarning: string | null = null;
        let rawNow: string | null = null;
        try {
          rawNow = window.localStorage.getItem(STORAGE_KEY);
        } catch {
          cleanupWarning = CLEANUP_REMOVE_ERROR;
        }
        if (cleanupWarning === null) {
          if (rawNow !== current.raw) {
            cleanupWarning = CLEANUP_CHANGED_ERROR;
          } else {
            try {
              window.localStorage.removeItem(STORAGE_KEY);
            } catch {
              cleanupWarning = CLEANUP_REMOVE_ERROR;
            }
          }
        }
        if (cleanupWarning === null) {
          clearImportOperation(userId);
        }
        setView({ kind: "success", batch: current, imported, cleanupWarning });
        onImportedRef.current?.();
        return;
      }

      if (result.aborted) {
        return;
      }
      if (result.status === 401 || result.code === "SESSION_REQUIRED") {
        onSessionExpiredRef.current?.();
        return;
      }
      setView({ kind: "error", batch: current });
    },
    [userId],
  );

  if (view === null) {
    return null;
  }

  return (
    <dialog
      ref={dialogRef}
      className="import-dialog"
      aria-labelledby="import-title"
      aria-describedby="import-description"
      onCancel={(event) => {
        event.preventDefault();
        if (view.kind === "offer" || view.kind === "error") {
          handleDecline();
        }
      }}
    >
      <div className="import-content">
        {(view.kind === "offer" || view.kind === "error") && (
          <>
            <p className="import-badge">IMPORTAÇÃO OPCIONAL</p>
            <h2 id="import-title">{OFFER_TITLE}</h2>
          </>
        )}

        {view.kind === "offer" && (
          <>
            <p id="import-description">{offerDescription(view.batch.summary.total)}</p>
            <p className="import-summary">{formatImportSummary(view.batch.summary)}</p>
            <div className="import-actions">
              <button
                type="button"
                className="primary-button"
                data-autofocus
                onClick={() => void handleImport(view.batch)}
              >
                Importar para minha conta
              </button>
              <button type="button" className="secondary-button" onClick={handleDecline}>
                Agora não
              </button>
            </div>
            <p id="import-offer-help" className="field-help">
              {OFFER_HELP}
            </p>
          </>
        )}

        {view.kind === "importing" && (
          <>
            <h2 id="import-title">Importando tarefas locais</h2>
            <p id="import-description">Não feche esta aba.</p>
            <progress className="import-progress" aria-label="Importando tarefas locais" />
            <p className="import-summary">{formatImportSummary(view.batch.summary)}</p>
            <button type="button" className="primary-button" disabled>
              Importando tarefas...
            </button>
          </>
        )}

        {view.kind === "error" && (
          <>
            <div className="import-alert" role="alert">
              <p>{IMPORT_ERROR}</p>
            </div>
            <p id="import-description">{IMPORT_ERROR_HELP}</p>
            <p className="import-summary">{formatImportSummary(view.batch.summary)}</p>
            <div className="import-actions">
              <button
                type="button"
                className="primary-button"
                data-autofocus
                onClick={() => void handleImport(view.batch)}
              >
                Tentar novamente
              </button>
              <button type="button" className="secondary-button" onClick={handleDecline}>
                Agora não
              </button>
            </div>
          </>
        )}

        {view.kind === "success" && (
          <>
            <h2 id="import-title">Importação concluída</h2>
            <p className="import-success" role="status">
              {successMessage(view.imported)}
            </p>
            <p id="import-description" className="import-summary">
              {formatImportSummary(view.batch.summary)}
            </p>
            {view.cleanupWarning !== null && (
              <div className="import-alert" role="alert">
                <p>{view.cleanupWarning}</p>
              </div>
            )}
            <p className="field-help">
              As tarefas foram adicionadas à sua conta nas colunas de origem.
            </p>
            <div className="import-actions">
              <button
                type="button"
                className="primary-button"
                data-autofocus
                onClick={view.cleanupWarning !== null ? handleDecline : () => setView(null)}
              >
                Ver meu quadro
              </button>
            </div>
          </>
        )}

        {view.kind === "cleanup-error" && (
          <>
            <h2 id="import-title">Importação já confirmada</h2>
            <p className="import-success" role="status">
              {successMessage(view.imported)}
            </p>
            <div className="import-alert" role="alert">
              <p>{CLEANUP_REMOVE_ERROR}</p>
            </div>
            <p id="import-description" className="import-summary">
              {formatImportSummary(view.batch.summary)}
            </p>
            <div className="import-actions">
              <button
                type="button"
                className="primary-button"
                data-autofocus
                onClick={handleDecline}
              >
                Ver meu quadro
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
