export const columns = ["backlog", "today", "doing", "done"] as const;
export type Column = (typeof columns)[number];
type LegacyTask = { id: string; title: string; column: Column };
export type Details = {
  title: string;
  description: string | null;
  priority: "low" | "medium" | "high" | null;
  label: string | null;
};
export type Task = LegacyTask & Details & { focusCycles: number };
export const emptyDetails = { description: null, priority: null, label: null };

function optionalText(value: unknown, limit: number) {
  if (value === null) return null;
  if (typeof value !== "string" || !value.isWellFormed() || value.includes("\0")) return undefined;
  const trimmed = value.trim();
  return [...trimmed].length <= limit ? trimmed || null : undefined;
}

export function readDetails(
  body: Record<string, unknown>,
  complete: boolean,
): { details: Details; field?: never } | { details?: never; field: string } {
  if (!isTitle(body.title)) return { field: "title" };
  const description = optionalText(
    "description" in body || complete ? body.description : null,
    500,
  );
  if (description === undefined) return { field: "description" };
  const priority = "priority" in body || complete ? body.priority : null;
  if (priority !== null && priority !== "low" && priority !== "medium" && priority !== "high") {
    return { field: "priority" };
  }
  const label = optionalText("label" in body || complete ? body.label : null, 30);
  if (label === undefined) return { field: "label" };
  return { details: { title: body.title.trim(), description, priority, label } };
}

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

export function legacyTasks(value: unknown): LegacyTask[] | undefined {
  if (!Array.isArray(value)) return undefined;

  const tasks: LegacyTask[] = [];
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
