/** The aria labels of every connections table's pagination. */
export const PAGINATION_LABELS = {
  nextPageLabel: 'Next page',
  previousPageLabel: 'Previous page',
  pageLabel: (pageNumber: number) => `Page ${pageNumber}`,
};

/** "1 match" or "2 matches" under a text filter. */
export function matchesCountText(count: number | undefined): string {
  return `${count ?? 0} ${count === 1 ? 'match' : 'matches'}`;
}
