import { COLUMNS, type Column } from "../model";
import type { ImportSummary } from "./legacy";

export const IMPORT_STATE_KEY = "kanban.import.v1";
const DECLINED_SESSION_PREFIX = "kanban.import.declined.";
const STATE_VERSION = 1;

export interface ImportOperationRecord {
  readonly batchHash: string;
  readonly operationId: string;
  readonly summary: ImportSummary;
  readonly confirmed?: { readonly imported: number };
}

interface StoredImportState {
  readonly version: typeof STATE_VERSION;
  readonly accounts: Record<string, ImportOperationRecord>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSummary(value: unknown): value is ImportSummary {
  if (!isRecord(value)) {
    return false;
  }
  const total = value.total;
  if (typeof total !== "number" || !Number.isInteger(total) || total < 0) {
    return false;
  }
  const counts = value.counts;
  if (!isRecord(counts)) {
    return false;
  }
  return COLUMNS.every((column: Column) => {
    const count = counts[column];
    return typeof count === "number" && Number.isInteger(count) && count >= 0;
  });
}

function parseRecord(value: unknown): ImportOperationRecord | null {
  if (!isRecord(value)) {
    return null;
  }
  const { batchHash, operationId, summary, confirmed } = value;
  if (
    typeof batchHash !== "string" ||
    batchHash.length === 0 ||
    typeof operationId !== "string" ||
    operationId.length === 0 ||
    !isSummary(summary)
  ) {
    return null;
  }
  if (confirmed !== undefined) {
    if (
      !isRecord(confirmed) ||
      !Number.isInteger(confirmed.imported) ||
      (confirmed.imported as number) < 0
    ) {
      return null;
    }
    return {
      batchHash,
      operationId,
      summary: {
        total: summary.total,
        counts: {
          backlog: summary.counts.backlog,
          today: summary.counts.today,
          doing: summary.counts.doing,
          done: summary.counts.done,
        },
      },
      confirmed: { imported: confirmed.imported as number },
    };
  }
  return {
    batchHash,
    operationId,
    summary: {
      total: summary.total,
      counts: {
        backlog: summary.counts.backlog,
        today: summary.counts.today,
        doing: summary.counts.doing,
        done: summary.counts.done,
      },
    },
  };
}

function emptyState(): StoredImportState {
  return { version: STATE_VERSION, accounts: {} };
}

function readState(): StoredImportState {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(IMPORT_STATE_KEY);
  } catch {
    return emptyState();
  }
  if (raw === null) {
    return emptyState();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptyState();
  }
  if (!isRecord(parsed) || parsed.version !== STATE_VERSION || !isRecord(parsed.accounts)) {
    return emptyState();
  }
  const accounts: Record<string, ImportOperationRecord> = {};
  for (const [userId, value] of Object.entries(parsed.accounts)) {
    const record = parseRecord(value);
    if (record !== null) {
      accounts[userId] = record;
    }
  }
  return { version: STATE_VERSION, accounts };
}

function writeState(state: StoredImportState): boolean {
  try {
    window.localStorage.setItem(IMPORT_STATE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function getImportOperation(userId: string): ImportOperationRecord | null {
  return readState().accounts[userId] ?? null;
}

export function savePendingImportOperation(userId: string, record: ImportOperationRecord): boolean {
  const state = readState();
  state.accounts[userId] = { ...record, confirmed: undefined };
  return writeState(state);
}

export function markImportOperationConfirmed(
  userId: string,
  record: ImportOperationRecord,
): boolean {
  if (record.confirmed === undefined) {
    return false;
  }
  const state = readState();
  state.accounts[userId] = {
    batchHash: record.batchHash,
    operationId: record.operationId,
    summary: record.summary,
    confirmed: { imported: record.confirmed.imported },
  };
  return writeState(state);
}

export function clearImportOperation(userId: string): void {
  const state = readState();
  if (state.accounts[userId] === undefined) {
    return;
  }
  delete state.accounts[userId];
  if (Object.keys(state.accounts).length === 0) {
    try {
      window.localStorage.removeItem(IMPORT_STATE_KEY);
    } catch {
      // Se a limpeza falhar, a chave legada já foi removida e não haverá nova oferta.
    }
    return;
  }
  writeState(state);
}

function declinedKey(userId: string): string {
  return `${DECLINED_SESSION_PREFIX}${userId}`;
}

export function isImportDeclinedInSession(userId: string): boolean {
  try {
    return window.sessionStorage.getItem(declinedKey(userId)) === "1";
  } catch {
    return false;
  }
}

export function declineImportInSession(userId: string): void {
  try {
    window.sessionStorage.setItem(declinedKey(userId), "1");
  } catch {
    // Sem sessionStorage, a oferta fica suprimida apenas enquanto o componente estiver montado.
  }
}
