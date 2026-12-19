export const COLUMNS = ["backlog", "today", "doing", "done"] as const;

export type Column = (typeof COLUMNS)[number];

export const COLUMN_LABELS: Readonly<Record<Column, string>> = {
  backlog: "Backlog",
  today: "Hoje",
  doing: "Em andamento",
  done: "Concluído",
};

export interface Task {
  readonly id: string;
  readonly title: string;
  readonly column: Column;
}

export type BoardErrorCode =
  | "TITLE_REQUIRED"
  | "INVALID_ID"
  | "DUPLICATE_ID"
  | "TASK_NOT_FOUND"
  | "SAME_COLUMN"
  | "INVALID_COLUMN"
  | "READ_ERROR"
  | "WRITE_ERROR";

export interface BoardError {
  readonly ok: false;
  readonly code: BoardErrorCode;
  readonly message: string;
}

export type Result<T> = { readonly ok: true; readonly value: T } | BoardError;

export type MoveResult =
  | { readonly ok: true; readonly moved: true; readonly tasks: readonly Task[] }
  | {
      readonly ok: false;
      readonly moved: false;
      readonly tasks: readonly Task[];
      readonly error: BoardError;
    };

const MESSAGES = {
  TITLE_REQUIRED: "Informe um título para criar a tarefa.",
  INVALID_ID: "A tarefa precisa de um identificador válido.",
  DUPLICATE_ID: "Já existe uma tarefa com este identificador.",
  TASK_NOT_FOUND: "Tarefa não encontrada no quadro.",
  SAME_COLUMN: "A tarefa já está nesta coluna.",
  INVALID_COLUMN: "Coluna de destino inválida.",
  READ_ERROR:
    "Não foi possível ler as tarefas salvas neste navegador. As tarefas atuais continuam nesta tela, mas nenhuma alteração será gravada até a leitura funcionar.",
  WRITE_ERROR:
    "Não foi possível salvar as alterações neste navegador. As tarefas continuam nesta tela, mas podem não permanecer ao recarregar.",
} as const satisfies Record<BoardErrorCode, string>;

export function boardError(code: BoardErrorCode): BoardError {
  return { ok: false, code, message: MESSAGES[code] };
}

export function isColumn(value: unknown): value is Column {
  return typeof value === "string" && (COLUMNS as readonly string[]).includes(value);
}

function isValidId(id: unknown): id is string {
  return typeof id === "string" && id.trim().length > 0;
}

function isValidTitle(title: unknown): title is string {
  return typeof title === "string" && title.trim().length > 0;
}

export function isValidTaskList(value: unknown): value is readonly Task[] {
  if (!Array.isArray(value)) {
    return false;
  }

  const seenIds = new Set<string>();
  for (const item of value) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      return false;
    }

    const candidate = item as Record<string, unknown>;
    if (!isValidId(candidate.id) || !isValidTitle(candidate.title) || !isColumn(candidate.column)) {
      return false;
    }
    if (seenIds.has(candidate.id)) {
      return false;
    }
    seenIds.add(candidate.id);
  }

  return true;
}

export function create(tasks: readonly Task[], id: string, title: string): Result<readonly Task[]> {
  const trimmedTitle = title.trim();
  if (trimmedTitle.length === 0) {
    return boardError("TITLE_REQUIRED");
  }
  if (!isValidId(id)) {
    return boardError("INVALID_ID");
  }
  if (tasks.some((task) => task.id === id)) {
    return boardError("DUPLICATE_ID");
  }

  const newTask: Task = { id, title: trimmedTitle, column: "backlog" };
  return { ok: true, value: [...tasks, newTask] };
}

function noop(tasks: readonly Task[], code: BoardErrorCode): MoveResult {
  return { ok: false, moved: false, tasks, error: boardError(code) };
}

export function move(tasks: readonly Task[], id: string, column: string): MoveResult {
  if (!isColumn(column)) {
    return noop(tasks, "INVALID_COLUMN");
  }

  const current = tasks.find((task) => task.id === id);
  if (!current) {
    return noop(tasks, "TASK_NOT_FOUND");
  }
  if (current.column === column) {
    return noop(tasks, "SAME_COLUMN");
  }

  const movedTask: Task = { ...current, column };
  const nextTasks = [...tasks.filter((task) => task.id !== id), movedTask];
  return { ok: true, moved: true, tasks: nextTasks };
}
