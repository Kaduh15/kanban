export const columns = ["backlog", "today", "doing", "done"] as const;
export type Column = (typeof columns)[number];
export type Task = { id: string; title: string; column: Column };

export function isColumn(value: unknown): value is Column {
  return columns.some((column) => column === value);
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value)
  );
}

export function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function isTitle(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.isWellFormed() &&
    !value.includes("\0")
  );
}

export function legacyTasks(value: unknown): Task[] | undefined {
  if (!Array.isArray(value)) return undefined;

  const tasks: Task[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    const { id, title, column } = object(item);
    if (
      typeof id !== "string" ||
      !id.trim() ||
      !isTitle(title) ||
      !isColumn(column) ||
      seen.has(id) ||
      Object.keys(object(item)).length !== 3
    ) {
      return undefined;
    }
    seen.add(id);
    tasks.push({ id, title, column });
  }
  return tasks;
}
