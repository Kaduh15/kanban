import { activeFilterCriteria, type TaskFilters } from "./filters";
import { isPriority, normalizeLabelKey, PRIORITIES, PRIORITY_LABELS, type Priority } from "./model";

interface BoardFiltersProps {
  filters: TaskFilters;
  labelSuggestions: readonly string[];
  showClear: boolean;
  onQueryChange: (query: string) => void;
  onPriorityChange: (priority: Priority | null) => void;
  onLabelChange: (label: string | null) => void;
  onClear: () => void;
}

export function BoardFilters({
  filters,
  labelSuggestions,
  showClear,
  onQueryChange,
  onPriorityChange,
  onLabelChange,
  onClear,
}: BoardFiltersProps) {
  const active = activeFilterCriteria(filters).length > 0;
  const activeCount = activeFilterCriteria(filters).length;
  const trimmedLabel = filters.label === null ? "" : filters.label.trim();
  const activeLabelKey = trimmedLabel.length > 0 ? normalizeLabelKey(trimmedLabel) : null;
  const selectedLabel =
    activeLabelKey === null
      ? ""
      : (labelSuggestions.find((suggestion) => normalizeLabelKey(suggestion) === activeLabelKey) ??
        trimmedLabel);
  const labelOptions =
    selectedLabel.length > 0 && !labelSuggestions.includes(selectedLabel)
      ? [...labelSuggestions, selectedLabel]
      : labelSuggestions;

  return (
    <section className="board-filters" aria-label="Busca e filtros">
      <div className="filter-field filter-search-field">
        <label htmlFor="board-filter-search" className="visually-hidden">
          Buscar por texto
        </label>
        <input
          id="board-filter-search"
          name="board-search"
          type="search"
          value={filters.query}
          placeholder="Buscar título ou descrição…"
          autoComplete="off"
          onChange={(event) => onQueryChange(event.target.value)}
        />
      </div>
      <div className="filter-field filter-select-field">
        <label htmlFor="board-filter-priority">Prioridade</label>
        <select
          id="board-filter-priority"
          name="board-priority"
          value={filters.priority ?? ""}
          onChange={(event) => {
            const value = event.target.value;
            onPriorityChange(isPriority(value) ? value : null);
          }}
        >
          <option value="">Todas</option>
          {PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {PRIORITY_LABELS[priority]}
            </option>
          ))}
        </select>
      </div>
      <div className="filter-field filter-select-field">
        <label htmlFor="board-filter-label">Etiqueta</label>
        <select
          id="board-filter-label"
          name="board-label"
          value={selectedLabel}
          onChange={(event) => {
            const value = event.target.value;
            onLabelChange(value.length > 0 ? value : null);
          }}
        >
          <option value="">Todas</option>
          {labelOptions.map((label) => (
            <option key={normalizeLabelKey(label)} value={label}>
              #{label}
            </option>
          ))}
        </select>
      </div>
      {active && (
        <span className="filter-status" aria-live="polite">
          Filtro ativo · {activeCount} {activeCount === 1 ? "critério" : "critérios"}
        </span>
      )}
      {active && showClear && (
        <button type="button" className="secondary-button filter-clear" onClick={onClear}>
          Limpar filtros
        </button>
      )}
    </section>
  );
}
