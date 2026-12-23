/** Repository filters as a form holds them. */
export interface FilterList {
  added: string[];
  /** What the filter field holds and has not been added yet. */
  draft: string;
}

export interface FilterRules {
  maxFilters: number;
  /** Why one filter is not valid, or null. */
  validateFilter: (filter: string) => string | null;
}

export const MATCH_ALL_FILTER = '*';
export const MAX_FILTER_LENGTH = 256;
const SCAN_FILTER_PATTERN = /^(?:[a-z0-9*]+(?:[._-][a-z0-9*]+)*\/)*[a-z0-9*]+(?:[._-][a-z0-9*]+)*$/;
const PREFIX_PATTERN = /^(?:[a-z0-9]+(?:[._-][a-z0-9]*)*\/)*[a-z0-9]*(?:[._-][a-z0-9]*)*$/;

export function toFilterList(filters: readonly string[]): FilterList {
  return { added: [...filters], draft: '' };
}

/** The filters to send: the added ones, plus one typed but not added yet. */
export function filtersOf({ added, draft }: FilterList): string[] {
  const filter = draft.trim();
  return filter ? [...added, filter] : [...added];
}

/** Why the filter field cannot be added to the list, or null when it can (or is empty). */
export function validateDraft(list: FilterList, rules: FilterRules): string | null {
  const filter = list.draft.trim();
  if (filter.length === 0) return null;
  if (filter.length > MAX_FILTER_LENGTH) {
    return `A filter can be at most ${MAX_FILTER_LENGTH} characters.`;
  }
  const error = rules.validateFilter(filter);
  if (error) return error;
  if (list.added.includes(filter)) return 'This filter is already in the list.';
  return list.added.length >= rules.maxFilters
    ? `You can add up to ${rules.maxFilters} filters.`
    : null;
}

export function validateScanFilter(filter: string): string | null {
  return SCAN_FILTER_PATTERN.test(filter)
    ? null
    : 'Use lowercase letters, numbers, ._-/ between them, and * as a wildcard.';
}

export function validatePrefixFilter(filter: string): string | null {
  return PREFIX_PATTERN.test(filter)
    ? null
    : 'Use lowercase letters, numbers and ._-/ from the start of a repository name.';
}
