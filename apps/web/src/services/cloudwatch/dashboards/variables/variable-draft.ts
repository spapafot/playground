import type { JsonObject } from '../json-values';
import {
  isValidPattern,
  MAX_VARIABLE_ID_LENGTH,
  MAX_VARIABLE_LABEL_LENGTH,
  MAX_VARIABLE_SEARCH_LENGTH,
  MAX_VARIABLE_VALUE_LENGTH,
  MAX_VARIABLE_VALUES,
  readVariables,
  VARIABLE_ID_PATTERN,
  type DashboardVariable,
  type VariableInputType,
  type VariableOption,
  type VariableType,
} from './dashboard-variables';
import { parseVariableSearch } from './variable-search';

export type VariableSource = 'values' | 'search';

/** The variable editor's fields, as text. */
export interface VariableDraft {
  type: VariableType;
  property: string;
  pattern: string;
  inputType: VariableInputType;
  source: VariableSource;
  /** One value per line, then a comma and its label: "us-east-1, N. Virginia". */
  valuesText: string;
  search: string;
  populateFrom: string;
  id: string;
  label: string;
  defaultValue: string;
  visible: boolean;
}

export type VariableDraftErrors = Partial<Record<keyof VariableDraft, string>>;

/** Fields a variable can hold that the editor writes; others in the stored variable are kept. */
const EDITED_FIELDS = [
  'type',
  'property',
  'pattern',
  'inputType',
  'id',
  'label',
  'defaultValue',
  'visible',
  'values',
  'search',
  'populateFrom',
] as const;

export function emptyVariableDraft(): VariableDraft {
  return {
    type: 'property',
    property: '',
    pattern: '',
    inputType: 'select',
    source: 'values',
    valuesText: '',
    search: '',
    populateFrom: '',
    id: '',
    label: '',
    defaultValue: '',
    visible: true,
  };
}

export function formatValuesText(options: readonly VariableOption[]): string {
  return options
    .map((option) => (option.label === null ? option.value : `${option.value}, ${option.label}`))
    .join('\n');
}

export function parseValuesText(text: string): VariableOption[] {
  return text.split('\n').flatMap((line) => {
    if (line.trim() === '') return [];
    const comma = line.indexOf(',');
    const value = (comma === -1 ? line : line.slice(0, comma)).trim();
    const label = comma === -1 ? '' : line.slice(comma + 1).trim();
    return [{ value, label: label === '' ? null : label }];
  });
}

export function draftFromVariable(variable: DashboardVariable): VariableDraft {
  return {
    type: variable.type,
    property: variable.property,
    pattern: variable.pattern,
    inputType: variable.inputType,
    source: variable.values.length === 0 && variable.search !== null ? 'search' : 'values',
    valuesText: formatValuesText(variable.values),
    search: variable.search ?? '',
    populateFrom: variable.populateFrom ?? '',
    id: variable.id,
    label: variable.ownLabel ?? '',
    defaultValue: variable.defaultValue ?? '',
    visible: variable.visible,
  };
}

/** The property name, or "pattern", made into a free variable id. */
export function defaultVariableId(draft: VariableDraft, takenIds: readonly string[]): string {
  const base =
    draft.type === 'property' && draft.property.trim() !== ''
      ? draft.property
          .trim()
          .replace(/[^0-9A-Za-z_-]/g, '_')
          .slice(0, MAX_VARIABLE_ID_LENGTH)
      : 'pattern';
  let id = base;
  for (let suffix = 2; takenIds.includes(id); suffix += 1) {
    id = `${base.slice(0, MAX_VARIABLE_ID_LENGTH - String(suffix).length - 1)}_${suffix}`;
  }
  return id;
}

function hasChoices(draft: VariableDraft): boolean {
  return draft.inputType !== 'input';
}

function valuesErrors(draft: VariableDraft): VariableDraftErrors {
  const options = parseValuesText(draft.valuesText);
  if (options.length === 0) return { valuesText: 'Enter at least one value.' };
  if (options.length > MAX_VARIABLE_VALUES) {
    return { valuesText: `Enter at most ${MAX_VARIABLE_VALUES} values.` };
  }
  if (options.some((option) => option.value === '')) {
    return { valuesText: 'Each line needs a value before its comma.' };
  }
  const tooLong = options.some(
    (option) =>
      option.value.length > MAX_VARIABLE_VALUE_LENGTH ||
      (option.label?.length ?? 0) > MAX_VARIABLE_VALUE_LENGTH,
  );
  if (tooLong) {
    return {
      valuesText: `Values and labels can have at most ${MAX_VARIABLE_VALUE_LENGTH} characters.`,
    };
  }
  const defaultValue = draft.defaultValue.trim();
  if (defaultValue !== '' && !options.some((option) => option.value === defaultValue)) {
    return { defaultValue: 'Enter one of the values, or leave it empty for the first one.' };
  }
  return {};
}

function searchErrors(draft: VariableDraft): VariableDraftErrors {
  const search = draft.search.trim();
  const errors: VariableDraftErrors = {};
  if (search === '') {
    errors.search = 'Enter a metric search.';
  } else if (search.length > MAX_VARIABLE_SEARCH_LENGTH) {
    errors.search = `Use at most ${MAX_VARIABLE_SEARCH_LENGTH} characters.`;
  } else if (parseVariableSearch(search) === null) {
    errors.search = 'Enter a search such as {AWS/Lambda,FunctionName} MetricName="Duration".';
  }
  if (draft.populateFrom.trim() === '') {
    errors.populateFrom = 'Choose the dimension that holds the values.';
  }
  return errors;
}

export function validateVariableDraft(
  draft: VariableDraft,
  takenIds: readonly string[],
): VariableDraftErrors {
  const errors: VariableDraftErrors = {};
  if (draft.type === 'property' && draft.property.trim() === '') {
    errors.property = 'Enter the property the variable changes.';
  }
  if (draft.type === 'pattern' && draft.pattern === '') {
    errors.pattern = 'Enter a pattern.';
  } else if (draft.type === 'pattern' && !isValidPattern(draft.pattern)) {
    errors.pattern = 'Enter a valid regular expression.';
  }
  if (hasChoices(draft)) {
    Object.assign(errors, draft.source === 'values' ? valuesErrors(draft) : searchErrors(draft));
  }
  const id = draft.id.trim();
  if (id !== '' && (id.length > MAX_VARIABLE_ID_LENGTH || !VARIABLE_ID_PATTERN.test(id))) {
    errors.id = `Use up to ${MAX_VARIABLE_ID_LENGTH} letters, numbers, hyphens and underscores.`;
  } else if (id !== '' && takenIds.includes(id)) {
    errors.id = 'Another variable uses this name.';
  }
  if (draft.label.trim().length > MAX_VARIABLE_LABEL_LENGTH) {
    errors.label = `Use at most ${MAX_VARIABLE_LABEL_LENGTH} characters.`;
  }
  if (!errors.defaultValue && draft.defaultValue.trim().length > MAX_VARIABLE_VALUE_LENGTH) {
    errors.defaultValue = `Use at most ${MAX_VARIABLE_VALUE_LENGTH} characters.`;
  }
  return errors;
}

/**
 * The variable as the body stores it. Editing keeps the fields Playground does not edit from
 * `previous`; fields that no longer apply (values after a switch to a search) are dropped.
 */
export function variableJson(
  draft: VariableDraft,
  takenIds: readonly string[],
  previous: JsonObject = {},
): JsonObject {
  const kept = Object.fromEntries(
    Object.entries(previous).filter(([key]) => !(EDITED_FIELDS as readonly string[]).includes(key)),
  );
  const result: JsonObject = { type: draft.type };
  if (draft.type === 'property') result.property = draft.property.trim();
  else result.pattern = draft.pattern;
  result.inputType = draft.inputType;
  result.id = draft.id.trim() === '' ? defaultVariableId(draft, takenIds) : draft.id.trim();
  if (draft.label.trim() !== '') result.label = draft.label.trim();
  if (draft.defaultValue.trim() !== '') result.defaultValue = draft.defaultValue.trim();
  result.visible = draft.visible;
  if (hasChoices(draft) && draft.source === 'values') {
    result.values = parseValuesText(draft.valuesText).map((option) =>
      option.label === null
        ? { value: option.value }
        : { value: option.value, label: option.label },
    );
  }
  if (hasChoices(draft) && draft.source === 'search') {
    result.search = draft.search.trim();
    result.populateFrom = draft.populateFrom.trim();
  }
  return { ...result, ...kept };
}

/** The draft as a variable, for the editor's preview and the widget count. */
export function draftAsVariable(
  draft: VariableDraft,
  takenIds: readonly string[],
): DashboardVariable {
  const [variable] = readVariables({ variables: [variableJson(draft, takenIds)] });
  if (!variable) throw new Error('A variable draft always reads back as a variable.');
  return variable;
}
