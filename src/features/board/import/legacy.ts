import { COLUMNS, COLUMN_LABELS, isColumn, type Column } from "../model";
import { BOARD_VERSION, STORAGE_KEY } from "../storage";

export interface LegacyTask {
  readonly id: string;
  readonly title: string;
  readonly column: Column;
}

export interface ImportSummary {
  readonly total: number;
  readonly counts: Readonly<Record<Column, number>>;
}

export interface LegacyBatch {
  readonly raw: string;
  readonly hash: string;
  readonly tasks: readonly LegacyTask[];
  readonly summary: ImportSummary;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLegacyTitle(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.isWellFormed() &&
    !value.includes("\0")
  );
}

function isLegacyId(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function summarizeTasks(tasks: readonly LegacyTask[]): ImportSummary {
  const counts: Record<Column, number> = { backlog: 0, today: 0, doing: 0, done: 0 };
  for (const task of tasks) {
    counts[task.column] += 1;
  }
  return { total: tasks.length, counts };
}

export function formatImportSummary(summary: ImportSummary): string {
  const totalLabel = summary.total === 1 ? "tarefa local" : "tarefas locais";
  const columns = COLUMNS.map(
    (column) => `${COLUMN_LABELS[column]} (${summary.counts[column]})`,
  ).join(" · ");
  return `${summary.total} ${totalLabel} · ${columns}`;
}

function hashBatch(raw: string): string {
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < raw.length; index += 1) {
    const code = raw.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193);
    second = Math.imul(second + code, 0x85ebca6b);
  }
  const a = (first >>> 0).toString(16).padStart(8, "0");
  const b = (second >>> 0).toString(16).padStart(8, "0");
  return `${a}${b}:${raw.length}`;
}

export function parseLegacyBoard(
  raw: string,
): { readonly tasks: readonly LegacyTask[]; readonly summary: ImportSummary } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.version !== BOARD_VERSION || !Array.isArray(parsed.tasks)) {
    return null;
  }

  const seenIds = new Set<string>();
  const tasks: LegacyTask[] = [];
  for (const item of parsed.tasks) {
    if (!isRecord(item) || Object.keys(item).length !== 3) {
      return null;
    }
    const { id, title, column } = item;
    if (!isLegacyId(id) || !isLegacyTitle(title) || !isColumn(column) || seenIds.has(id)) {
      return null;
    }
    seenIds.add(id);
    tasks.push({ id, title, column });
  }
  return { tasks, summary: summarizeTasks(tasks) };
}

export function readLegacyBatch(): LegacyBatch | null {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (raw === null) {
    return null;
  }
  const parsed = parseLegacyBoard(raw);
  if (parsed === null || parsed.tasks.length === 0) {
    return null;
  }
  return {
    raw,
    hash: hashBatch(raw),
    tasks: parsed.tasks,
    summary: parsed.summary,
  };
}
