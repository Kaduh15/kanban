import { normalizeLabelKey, PRIORITY_LABELS, type Priority, type Task } from "./model";

export interface TaskFilters {
  readonly query: string;
  readonly priority: Priority | null;
  readonly label: string | null;
}

export const EMPTY_FILTERS: TaskFilters = {
  query: "",
  priority: null,
  label: null,
};

export function normalizeSearchText(value: string): string {
  return value.trim().normalize("NFC").toLocaleLowerCase("pt-BR");
}

export function activeFilterCriteria(filters: TaskFilters): readonly string[] {
  const criteria: string[] = [];
  const query = filters.query.trim();
  if (query.length > 0) {
    criteria.push(`“${query}”`);
  }
  if (filters.priority !== null) {
    criteria.push(PRIORITY_LABELS[filters.priority]);
  }
  const label = filters.label === null ? "" : filters.label.trim();
  if (label.length > 0) {
    criteria.push(`#${label}`);
  }
  return criteria;
}

export function hasActiveFilters(filters: TaskFilters): boolean {
  return activeFilterCriteria(filters).length > 0;
}

export function describeActiveFilters(filters: TaskFilters): string {
  return activeFilterCriteria(filters).join(" + ");
}

export function filterTasks(tasks: readonly Task[], filters: TaskFilters): readonly Task[] {
  const query = normalizeSearchText(filters.query);
  const label = filters.label === null ? "" : filters.label.trim();
  const labelKey = label.length > 0 ? normalizeLabelKey(label) : null;
  if (query.length === 0 && filters.priority === null && labelKey === null) {
    return tasks;
  }

  return tasks.filter((task) => {
    if (query.length > 0) {
      const title = normalizeSearchText(task.title);
      const description =
        typeof task.description === "string" ? normalizeSearchText(task.description) : "";
      if (!title.includes(query) && !description.includes(query)) {
        return false;
      }
    }
    if (filters.priority !== null && (task.priority ?? null) !== filters.priority) {
      return false;
    }
    if (labelKey !== null && normalizeLabelKey(task.label ?? "") !== labelKey) {
      return false;
    }
    return true;
  });
}
