import type { ArchiveRuleCriterion, CriterionOperator } from './access-analyzer-api';

const NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]*$/;
const MAX_NAME_LENGTH = 255;
const BOOLEAN_PROPERTIES = ['isPublic'];

/** Analyzer and archive rule names follow the same Access Analyzer rule. */
export function validateAccessAnalyzerName(name: string, label: string): string | null {
  if (!name) return `Enter the ${label}.`;
  if (name.length > MAX_NAME_LENGTH) {
    return `The ${label} can have at most ${MAX_NAME_LENGTH} characters.`;
  }
  if (!NAME_PATTERN.test(name)) {
    return `Start the ${label} with a letter and use only letters, numbers, periods, hyphens and underscores.`;
  }
  return null;
}

/** One criterion row as the form holds it: values separated by commas. */
export interface CriterionDraft {
  key: string;
  operator: CriterionOperator;
  values: string;
}

export interface CriterionErrors {
  key?: string;
  values?: string;
}

export function splitValues(text: string): string[] {
  return text
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

function isBooleanCriterion(draft: CriterionDraft): boolean {
  return draft.operator === 'exists' || BOOLEAN_PROPERTIES.includes(draft.key);
}

export function validateCriteria(drafts: CriterionDraft[]): Record<number, CriterionErrors> {
  const errors: Record<number, CriterionErrors> = {};
  const seenKeys = new Set<string>();
  drafts.forEach((draft, index) => {
    const draftErrors: CriterionErrors = {};
    if (!draft.key) draftErrors.key = 'Choose a property.';
    else if (seenKeys.has(draft.key)) draftErrors.key = 'Use each property once.';
    seenKeys.add(draft.key);
    const values = splitValues(draft.values);
    if (values.length === 0) {
      draftErrors.values = 'Enter a value.';
    } else if (
      isBooleanCriterion(draft) &&
      values.some((value) => !['true', 'false'].includes(value))
    ) {
      draftErrors.values = 'Enter true or false.';
    }
    if (draftErrors.key || draftErrors.values) errors[index] = draftErrors;
  });
  return errors;
}

export function toCriteria(drafts: CriterionDraft[]): ArchiveRuleCriterion[] {
  return drafts.map((draft) => ({
    key: draft.key,
    operator: draft.operator,
    values:
      draft.operator === 'exists'
        ? splitValues(draft.values).slice(0, 1)
        : splitValues(draft.values),
  }));
}

export function toDrafts(criteria: ArchiveRuleCriterion[]): CriterionDraft[] {
  return criteria.map((criterion) => ({
    key: criterion.key,
    operator: criterion.operator,
    values: criterion.values.join(', '),
  }));
}

export const EMPTY_CRITERION: CriterionDraft = { key: '', operator: 'eq', values: '' };
