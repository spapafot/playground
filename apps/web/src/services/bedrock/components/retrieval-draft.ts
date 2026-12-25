import type { RetrievalSettings, SearchType } from '../bedrock-types';

const MAX_SOURCE_CHUNKS = 100;
const NUMBER_PATTERN = /^-?\d+(\.\d+)?$/;
const QUOTED_PATTERN = /^"(.*)"$/;

/** The operators of one metadata key; "andAll" and "orAll", which group filters, are left out. */
export const FILTER_OPERATORS = [
  'equals',
  'notEquals',
  'greaterThan',
  'greaterThanOrEquals',
  'lessThan',
  'lessThanOrEquals',
  'in',
  'notIn',
  'startsWith',
  'listContains',
  'stringContains',
] as const;

/** Operators that only a Knowledge Base with its own vector store takes. */
export const UNMANAGED_OPERATORS: ReadonlySet<string> = new Set(['startsWith', 'stringContains']);

const NUMBER_OPERATORS = new Set([
  'greaterThan',
  'greaterThanOrEquals',
  'lessThan',
  'lessThanOrEquals',
]);
const LIST_OPERATORS = new Set(['in', 'notIn']);
const EQUALITY_OPERATORS = new Set(['equals', 'notEquals']);

/** The console's "Configurations" of a knowledge base search as the user types them. */
export interface RetrievalDraft {
  overridesSearch: boolean;
  searchType: SearchType;
  numberOfResults: string;
  filterKey: string;
  filterOperator: string | null;
  filterValue: string;
}

export interface RetrievalErrors {
  numberOfResults?: string;
  filterKey?: string;
  filterOperator?: string;
  filterValue?: string;
}

export const DEFAULT_RETRIEVAL_DRAFT: RetrievalDraft = {
  overridesSearch: false,
  searchType: 'HYBRID',
  numberOfResults: '',
  filterKey: '',
  filterOperator: null,
  filterValue: '',
};

function chunkCountError(text: string): string | undefined {
  if (!text) return undefined;
  const count = Number(text);
  const isValid = Number.isInteger(count) && count >= 1 && count <= MAX_SOURCE_CHUNKS;
  return isValid ? undefined : `Enter a number between 1 and ${MAX_SOURCE_CHUNKS}`;
}

function splitList(text: string): string[] {
  return text
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function filterValueError(value: string, operator: string | null): string | undefined {
  if (!value) return 'Enter a value.';
  if (operator && NUMBER_OPERATORS.has(operator) && !NUMBER_PATTERN.test(value)) {
    return 'This operator compares numbers. Enter a number.';
  }
  if (operator && LIST_OPERATORS.has(operator) && splitList(value).length === 0) {
    return 'Enter one or more values with commas between them.';
  }
  return undefined;
}

export function validateRetrievalDraft(draft: RetrievalDraft): RetrievalErrors {
  const { filterKey, filterOperator, filterValue } = draft;
  const key = filterKey.trim();
  const value = filterValue.trim();
  const hasFilter = Boolean(key || filterOperator || value);
  return {
    numberOfResults: chunkCountError(draft.numberOfResults.trim()),
    filterKey: hasFilter && !key ? 'Enter a key.' : undefined,
    filterOperator: hasFilter && !filterOperator ? 'Select an operator.' : undefined,
    filterValue: hasFilter ? filterValueError(value, filterOperator) : undefined,
  };
}

export function hasRetrievalErrors(draft: RetrievalDraft): boolean {
  return Object.values(validateRetrievalDraft(draft)).some(Boolean);
}

/**
 * Metadata values have a type: 2026 and true are compared as a number and a Boolean, "2026" in
 * quotes as text.
 */
function parseFilterValue(value: string, operator: string): string | number | boolean | string[] {
  if (LIST_OPERATORS.has(operator)) return splitList(value);
  if (NUMBER_OPERATORS.has(operator)) return Number(value);
  if (!EQUALITY_OPERATORS.has(operator)) return value;
  if (NUMBER_PATTERN.test(value)) return Number(value);
  if (value === 'true' || value === 'false') return value === 'true';
  return QUOTED_PATTERN.exec(value)?.[1] ?? value;
}

export function toRetrievalSettings(draft: RetrievalDraft): RetrievalSettings {
  const { filterOperator } = draft;
  const chunkCount = draft.numberOfResults.trim();
  return {
    numberOfResults: chunkCount ? Number(chunkCount) : undefined,
    searchType: draft.overridesSearch ? draft.searchType : undefined,
    filter: filterOperator
      ? {
          key: draft.filterKey.trim(),
          operator: filterOperator,
          value: parseFilterValue(draft.filterValue.trim(), filterOperator),
        }
      : undefined,
  };
}
