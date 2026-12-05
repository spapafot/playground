import type { TableSummary } from '../dynamodb-types';

/** The tag key and value chosen in the "Filter by tag" selects; null means "Any". */
export interface TagFilter {
  tagKey: string | null;
  tagValue: string | null;
}

export const NO_TAG_FILTER: TagFilter = { tagKey: null, tagValue: null };

function sortedUnique(values: string[]): string[] {
  return [...new Set(values)].sort((first, second) => first.localeCompare(second));
}

export function collectTagKeys(tables: readonly TableSummary[]): string[] {
  return sortedUnique(tables.flatMap((table) => Object.keys(table.tags)));
}

export function collectTagValues(tables: readonly TableSummary[], tagKey: string): string[] {
  return sortedUnique(
    tables.flatMap((table) => (tagKey in table.tags ? [table.tags[tagKey] ?? ''] : [])),
  );
}

export function matchesTagFilter(table: TableSummary, filter: TagFilter): boolean {
  if (filter.tagKey === null) {
    return true;
  }
  if (!(filter.tagKey in table.tags)) {
    return false;
  }
  return filter.tagValue === null || table.tags[filter.tagKey] === filter.tagValue;
}

/** "Find tables" matches any part of the name, ignoring case. */
export function matchesTableName(table: TableSummary, filteringText: string): boolean {
  return table.name.toLowerCase().includes(filteringText.trim().toLowerCase());
}
