import type { PaginationProps } from '@cloudscape-design/components/pagination';

export const PAGINATION_LABELS: PaginationProps.Labels = {
  nextPageLabel: 'Next page',
  previousPageLabel: 'Previous page',
  pageLabel: (pageNumber) => `Page ${pageNumber}`,
};

/** Case-insensitive match of the filter text against any of the fields. */
export function matchesAny(fields: readonly (string | null)[], filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return fields.some((field) => (field ?? '').toLowerCase().includes(searchText));
}
