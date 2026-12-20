export const COLUMNS = ["backlog", "today", "doing", "done"] as const;

export type Column = (typeof COLUMNS)[number];

export const COLUMN_LABELS: Readonly<Record<Column, string>> = {
  backlog: "Backlog",
  today: "Hoje",
  doing: "Em andamento",
  done: "Concluído",
};

export const PRIORITIES = ["low", "medium", "high"] as const;

export type Priority = (typeof PRIORITIES)[number];

export const PRIORITY_LABELS: Readonly<Record<Priority, string>> = {
  low: "Baixa",
  medium: "Média",
  high: "Alta",
};

export const FIELD_PRIORITY_OPTIONS: readonly {
  readonly value: Priority | null;
  readonly label: string;
}[] = [
  { value: null, label: "Sem prioridade" },
  { value: "low", label: "Baixa" },
  { value: "medium", label: "Média" },
  { value: "high", label: "Alta" },
];

export interface Task {
  readonly id: string;
  readonly title: string;
  readonly column: Column;
  readonly description?: string | null;
  readonly priority?: Priority | null;
  readonly label?: string | null;
  readonly focusCycles?: number;
}

export function taskFocusCycles(task: Task): number {
  const cycles = task.focusCycles;
  return typeof cycles === "number" && Number.isInteger(cycles) && cycles >= 0 ? cycles : 0;
}

export interface TaskDetails {
  readonly title: string;
  readonly description: string | null;
  readonly priority: Priority | null;
  readonly label: string | null;
}

export interface TaskDraft {
  readonly title: string;
  readonly description: string;
  readonly priority: Priority | null;
  readonly label: string;
}

export type TaskField = "title" | "description" | "label";

export interface TaskFieldErrors {
  readonly title?: string;
  readonly description?: string;
  readonly label?: string;
}

export interface FieldFocusRequest {
  readonly field: TaskField;
  readonly nonce: number;
}

export const DESCRIPTION_MAX = 500;
export const LABEL_MAX = 30;
export const TITLE_REQUIRED_CREATE = "Informe um título para criar a tarefa.";
export const TITLE_REQUIRED_SAVE = "Informe um título para salvar a tarefa.";
export const DESCRIPTION_TOO_LONG = `A descrição curta deve ter no máximo ${DESCRIPTION_MAX} caracteres.`;
export const LABEL_TOO_LONG = `A etiqueta deve ter no máximo ${LABEL_MAX} caracteres.`;
export const DESCRIPTION_INVALID = "A descrição curta contém caracteres inválidos.";
export const LABEL_INVALID = "A etiqueta contém caracteres inválidos.";

export function isPriority(value: unknown): value is Priority {
  return typeof value === "string" && (PRIORITIES as readonly string[]).includes(value);
}

export function normalizeLabelKey(value: string): string {
  return value.trim().normalize("NFC").toLocaleLowerCase("pt-BR");
}

export function getLabelSuggestions(tasks: readonly Task[]): readonly string[] {
  const seen = new Set<string>();
  const suggestions: string[] = [];
  for (const task of tasks) {
    const label = task.label;
    if (typeof label !== "string") {
      continue;
    }
    const trimmed = label.trim();
    if (trimmed.length === 0) {
      continue;
    }
    const key = normalizeLabelKey(trimmed);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    suggestions.push(trimmed);
  }
  return suggestions;
}

function isWellFormedOptional(value: string): boolean {
  return value.isWellFormed() && !value.includes("\0");
}

export function validateTaskDraft(
  draft: TaskDraft,
  titleMessage: string,
):
  | { readonly ok: true; readonly details: TaskDetails }
  | {
      readonly ok: false;
      readonly errors: TaskFieldErrors;
      readonly firstField: TaskField;
    } {
  const errors: Record<TaskField, string | undefined> = {
    title: undefined,
    description: undefined,
    label: undefined,
  };
  const title = draft.title.trim();
  if (title.length === 0) {
    errors.title = titleMessage;
  } else if (!isWellFormedOptional(draft.title)) {
    errors.title = "O título contém caracteres inválidos.";
  }
  const description = draft.description.trim();
  if (!isWellFormedOptional(draft.description)) {
    errors.description = DESCRIPTION_INVALID;
  } else if ([...description].length > DESCRIPTION_MAX) {
    errors.description = DESCRIPTION_TOO_LONG;
  }
  const label = draft.label.trim();
  if (!isWellFormedOptional(draft.label)) {
    errors.label = LABEL_INVALID;
  } else if ([...label].length > LABEL_MAX) {
    errors.label = LABEL_TOO_LONG;
  }
  const firstField = (["title", "description", "label"] as const).find(
    (field) => errors[field] !== undefined,
  );
  if (firstField !== undefined) {
    const cleaned: TaskFieldErrors = {
      ...(errors.title !== undefined ? { title: errors.title } : {}),
      ...(errors.description !== undefined ? { description: errors.description } : {}),
      ...(errors.label !== undefined ? { label: errors.label } : {}),
    };
    return { ok: false, errors: cleaned, firstField };
  }
  return {
    ok: true,
    details: {
      title,
      description: description.length > 0 ? description : null,
      priority: draft.priority,
      label: label.length > 0 ? label : null,
    },
  };
}

export function sameTaskDetails(left: TaskDetails, right: TaskDetails): boolean {
  return (
    left.title === right.title &&
    left.description === right.description &&
    left.priority === right.priority &&
    left.label === right.label
  );
}

export function emptyTaskDraft(): TaskDraft {
  return { title: "", description: "", priority: null, label: "" };
}

export function taskDraftFromTask(task: Task): TaskDraft {
  return {
    title: task.title,
    description: task.description ?? "",
    priority: task.priority ?? null,
    label: task.label ?? "",
  };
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
    if (candidate.description !== undefined && candidate.description !== null) {
      if (
        typeof candidate.description !== "string" ||
        !isWellFormedOptional(candidate.description) ||
        candidate.description.trim().length === 0 ||
        [...candidate.description.trim()].length > DESCRIPTION_MAX
      ) {
        return false;
      }
    }
    if (
      candidate.priority !== undefined &&
      candidate.priority !== null &&
      !isPriority(candidate.priority)
    ) {
      return false;
    }
    if (candidate.label !== undefined && candidate.label !== null) {
      if (
        typeof candidate.label !== "string" ||
        !isWellFormedOptional(candidate.label) ||
        candidate.label.trim().length === 0 ||
        [...candidate.label.trim()].length > LABEL_MAX
      ) {
        return false;
      }
    }
    if (
      candidate.focusCycles !== undefined &&
      (typeof candidate.focusCycles !== "number" ||
        !Number.isInteger(candidate.focusCycles) ||
        candidate.focusCycles < 0)
    ) {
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
