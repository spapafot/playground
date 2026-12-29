import type { FilterScalar, RetrievalSettings, SearchType } from '../bedrock-types';

export const MAX_SOURCE_CHUNKS = 100;
const NUMBER_PATTERN = /^-?\d+(\.\d+)?$/;
const QUOTED_PATTERN = /^"(.*)"$/;
// The values between commas; a comma inside of quotes belongs to the value
const LIST_ITEM_PATTERN = /(?:"[^"]*"(?=\s*(?:,|$))|[^,])+/g;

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

function chunkCountError(text: string, maxCount: number): string | undefined {
  if (!text) return undefined;
  const count = Number(text);
  const isValid = Number.isInteger(count) && count >= 1 && count <= maxCount;
  return isValid ? undefined : `Enter a number between 1 and ${maxCount}`;
}

function splitList(text: string): string[] {
  return (text.match(LIST_ITEM_PATTERN) ?? []).map((item) => item.trim()).filter(Boolean);
}

function unquote(value: string): string {
  return QUOTED_PATTERN.exec(value)?.[1] ?? value;
}

function filterValueError(value: string, operator: string | null): string | undefined {
  if (!unquote(value)) return 'Enter a value.';
  if (operator && NUMBER_OPERATORS.has(operator) && !NUMBER_PATTERN.test(value)) {
    return 'This operator compares numbers. Enter a number.';
  }
  if (!operator || !LIST_OPERATORS.has(operator)) return undefined;
  const items = splitList(value).map(unquote);
  return items.length > 0 && items.every(Boolean)
    ? undefined
    : 'Enter one or more values with commas between them.';
}

export function validateRetrievalDraft(
  draft: RetrievalDraft,
  maxSourceChunks = MAX_SOURCE_CHUNKS,
): RetrievalErrors {
  const { filterKey, filterOperator, filterValue } = draft;
  const key = filterKey.trim();
  const value = filterValue.trim();
  const hasFilter = Boolean(key || filterOperator || value);
  return {
    numberOfResults: chunkCountError(draft.numberOfResults.trim(), maxSourceChunks),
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
function parseScalar(value: string): FilterScalar {
  if (NUMBER_PATTERN.test(value)) return Number(value);
  if (value === 'true' || value === 'false') return value === 'true';
  return unquote(value);
}

function parseFilterValue(value: string, operator: string): FilterScalar | FilterScalar[] {
  if (LIST_OPERATORS.has(operator)) return splitList(value).map(parseScalar);
  if (NUMBER_OPERATORS.has(operator)) return Number(value);
  return EQUALITY_OPERATORS.has(operator) ? parseScalar(value) : unquote(value);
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
