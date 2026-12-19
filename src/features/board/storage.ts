import { boardError, isColumn, isValidTaskList, type Result, type Task } from "./model";

export const STORAGE_KEY = "kanban.board.v1";
export const BOARD_VERSION = 1;

interface StoredBoard {
  readonly version: typeof BOARD_VERSION;
  readonly tasks: readonly Task[];
}

function parseStoredBoard(raw: string): readonly Task[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return null;
  }

  const board = parsed as Record<string, unknown>;
  if (board.version !== BOARD_VERSION || !Array.isArray(board.tasks)) {
    return null;
  }

  const seenIds = new Set<string>();
  const tasks: Task[] = [];
  for (const item of board.tasks) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      return null;
    }

    const candidate = item as Record<string, unknown>;
    if (
      typeof candidate.id !== "string" ||
      candidate.id.trim().length === 0 ||
      typeof candidate.title !== "string" ||
      candidate.title.trim().length === 0 ||
      !isColumn(candidate.column) ||
      seenIds.has(candidate.id)
    ) {
      return null;
    }

    seenIds.add(candidate.id);
    tasks.push({ id: candidate.id, title: candidate.title, column: candidate.column });
  }

  return tasks;
}

export function load(): Result<readonly Task[]> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return { ok: true, value: [] };
    }

    const tasks = parseStoredBoard(raw);
    if (tasks === null) {
      return boardError("READ_ERROR");
    }
    return { ok: true, value: tasks };
  } catch {
    return boardError("READ_ERROR");
  }
}

export function save(tasks: readonly Task[]): Result<void> {
  if (!isValidTaskList(tasks)) {
    return boardError("WRITE_ERROR");
  }

  const snapshot: StoredBoard = {
    version: BOARD_VERSION,
    tasks: tasks.map((task) => ({ id: task.id, title: task.title, column: task.column })),
  };

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    return { ok: true, value: undefined };
  } catch {
    return boardError("WRITE_ERROR");
  }
}
