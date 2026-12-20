import { useEffect, useRef } from "react";
import {
  DESCRIPTION_MAX,
  FIELD_PRIORITY_OPTIONS,
  type FieldFocusRequest,
  LABEL_MAX,
  normalizeLabelKey,
  type Priority,
  type TaskFieldErrors,
} from "./model";

interface OptionalFieldsProps {
  idPrefix: string;
  description: string;
  priority: Priority | null;
  label: string;
  errors: TaskFieldErrors;
  focusRequest: FieldFocusRequest | null;
  suggestions: readonly string[];
  disabled?: boolean;
  onDescriptionChange: (value: string) => void;
  onPriorityChange: (value: Priority | null) => void;
  onLabelChange: (value: string) => void;
}

export function OptionalFields({
  idPrefix,
  description,
  priority,
  label,
  errors,
  focusRequest,
  suggestions,
  disabled = false,
  onDescriptionChange,
  onPriorityChange,
  onLabelChange,
}: OptionalFieldsProps) {
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const labelRef = useRef<HTMLInputElement>(null);
  const descriptionId = `${idPrefix}-description`;
  const descriptionErrorId = `${idPrefix}-description-error`;
  const descriptionHelpId = `${idPrefix}-description-help`;
  const priorityLabelId = `${idPrefix}-priority-label`;
  const labelId = `${idPrefix}-label`;
  const labelErrorId = `${idPrefix}-label-error`;
  const labelHelpId = `${idPrefix}-label-help`;
  const suggestionsId = `${idPrefix}-label-suggestions`;
  const datalistId = `${idPrefix}-label-options`;

  useEffect(() => {
    if (focusRequest === null || focusRequest.nonce <= 0) {
      return;
    }
    if (focusRequest.field === "description") {
      descriptionRef.current?.focus();
    } else if (focusRequest.field === "label") {
      labelRef.current?.focus();
    }
  }, [focusRequest]);

  const trimmed = label.trim();
  const normalized = normalizeLabelKey(trimmed);
  const filteredSuggestions =
    normalized.length === 0
      ? suggestions
      : suggestions.filter((suggestion) => normalizeLabelKey(suggestion).includes(normalized));

  return (
    <div className="optional-fields">
      <div className="field-group">
        <label htmlFor={descriptionId}>Descrição curta (opcional)</label>
        <textarea
          ref={descriptionRef}
          id={descriptionId}
          name="description"
          rows={2}
          value={description}
          placeholder="Ex.: Conferir despesas fixas do mês e separar valor de reserva."
          disabled={disabled}
          aria-invalid={errors.description !== undefined}
          aria-describedby={
            errors.description !== undefined
              ? `${descriptionErrorId} ${descriptionHelpId}`
              : descriptionHelpId
          }
          onChange={(event) => onDescriptionChange(event.target.value)}
        />
        {errors.description !== undefined && (
          <p id={descriptionErrorId} className="field-error">
            {errors.description}
          </p>
        )}
        <p id={descriptionHelpId} className="field-help">
          Opcional · até {DESCRIPTION_MAX} caracteres.
        </p>
      </div>

      <fieldset className="field-group priority-fieldset">
        <legend id={priorityLabelId} className="field-label">
          Prioridade (opcional)
        </legend>
        <div className="priority-options">
          {FIELD_PRIORITY_OPTIONS.map((option) => (
            <button
              key={option.value ?? "none"}
              type="button"
              className={`priority-option${
                priority === option.value ? " priority-option-selected" : ""
              }`}
              aria-pressed={priority === option.value}
              disabled={disabled}
              onClick={() => onPriorityChange(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="field-group label-field">
        <label htmlFor={labelId}>Etiqueta (até 1, opcional · texto livre)</label>
        <input
          ref={labelRef}
          id={labelId}
          name="label"
          type="text"
          value={label}
          placeholder="Ex.: Casa"
          autoComplete="off"
          list={suggestions.length > 0 ? datalistId : undefined}
          aria-controls={suggestions.length > 0 ? suggestionsId : undefined}
          disabled={disabled}
          aria-invalid={errors.label !== undefined}
          aria-describedby={
            errors.label !== undefined ? `${labelErrorId} ${labelHelpId}` : labelHelpId
          }
          onChange={(event) => onLabelChange(event.target.value)}
        />
        {suggestions.length > 0 && (
          <datalist id={datalistId}>
            {suggestions.map((suggestion) => (
              <option key={suggestion} value={suggestion} />
            ))}
          </datalist>
        )}
        {errors.label !== undefined && (
          <p id={labelErrorId} className="field-error">
            {errors.label}
          </p>
        )}
        <p id={labelHelpId} className="field-help">
          Opcional · até {LABEL_MAX} caracteres. O # é apenas visual.
        </p>
        {suggestions.length > 0 && (
          <div id={suggestionsId} className="label-suggestions">
            <p className="label-suggestions-title">SUGESTÕES DAS ETIQUETAS JÁ USADAS NA CONTA:</p>
            {filteredSuggestions.length > 0 ? (
              <div className="label-suggestion-list">
                {filteredSuggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="label-suggestion"
                    disabled={disabled}
                    onClick={() => onLabelChange(suggestion)}
                  >
                    #{suggestion}
                  </button>
                ))}
              </div>
            ) : (
              <p className="field-help">Nenhuma etiqueta existente corresponde ao texto.</p>
            )}
            <p className="field-help">
              Clique em uma sugestão ou digite um novo nome (ex.: Trabalho).
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
