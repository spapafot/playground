export type SortDirection = 'ascending' | 'descending';

export interface TableSort {
  columnId: string;
  direction: SortDirection;
}

export type SortValue = string | number | Date | null | undefined;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function isMissing(value: SortValue): value is null | undefined {
  return value === null || value === undefined || value === '';
}

function compareValues(left: SortValue, right: SortValue): number {
  // Missing values sort last in both directions; the caller flips only present values.
  if (isMissing(left) || isMissing(right)) {
    return 0;
  }
  if (left instanceof Date && right instanceof Date) {
    return left.getTime() - right.getTime();
  }
  if (typeof left === 'number' && typeof right === 'number') {
    return left - right;
  }
  return collator.compare(String(left), String(right));
}

/** A stable sort that keeps missing values at the end in either direction. */
export function sortItems<Item>(
  items: readonly Item[],
  sortValue: (item: Item) => SortValue,
  direction: SortDirection,
): Item[] {
  const factor = direction === 'ascending' ? 1 : -1;
  return items
    .map((item, index) => ({ item, index, value: sortValue(item) }))
    .sort((left, right) => {
      const leftMissing = isMissing(left.value);
      const rightMissing = isMissing(right.value);
      if (leftMissing !== rightMissing) {
        return leftMissing ? 1 : -1;
      }
      return factor * compareValues(left.value, right.value) || left.index - right.index;
    })
    .map(({ item }) => item);
}

/** Unsorted, then ascending, then descending, then unsorted again (as both console tables). */
export function nextSort(current: TableSort | undefined, columnId: string): TableSort | undefined {
  if (current?.columnId !== columnId) {
    return { columnId, direction: 'ascending' };
  }
  return current.direction === 'ascending' ? { columnId, direction: 'descending' } : undefined;
}

export function totalPageCount(itemCount: number, pageSize: number): number {
  return Math.max(1, Math.ceil(itemCount / pageSize));
}

/** The items of one 1-based page. */
export function pageSlice<Item>(items: readonly Item[], page: number, pageSize: number): Item[] {
  const start = (page - 1) * pageSize;
  return items.slice(start, start + pageSize);
}

export type PageRangeItem = number | 'dots';

/** Pages always shown at each end of the range. */
const BOUNDARY_PAGES = 1;

/**
 * The page buttons of Mantine's pagination (mantine-react-table's toolbar): the first and last
 * page, the current page with one sibling on each side, and dots for the gaps, always 7 slots.
 * For 36 pages on page 1: 1 2 3 4 5 ... 36.
 */
export function pageRange(currentPage: number, totalPages: number, siblings = 1): PageRangeItem[] {
  const slotCount = siblings * 2 + 3 + BOUNDARY_PAGES * 2;
  if (totalPages <= slotCount) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  const leftSibling = Math.max(currentPage - siblings, BOUNDARY_PAGES);
  const rightSibling = Math.min(currentPage + siblings, totalPages - BOUNDARY_PAGES);
  const showLeftDots = leftSibling > BOUNDARY_PAGES + 2;
  const showRightDots = rightSibling < totalPages - (BOUNDARY_PAGES + 1);
  const edgeCount = siblings * 2 + BOUNDARY_PAGES + 2;
  const range = (from: number, to: number): number[] =>
    Array.from({ length: to - from + 1 }, (_, index) => from + index);

  if (!showLeftDots && showRightDots) {
    return [...range(1, edgeCount), 'dots', ...range(totalPages - BOUNDARY_PAGES + 1, totalPages)];
  }
  if (showLeftDots && !showRightDots) {
    return [...range(1, BOUNDARY_PAGES), 'dots', ...range(totalPages - edgeCount + 1, totalPages)];
  }
  return [
    ...range(1, BOUNDARY_PAGES),
    'dots',
    ...range(leftSibling, rightSibling),
    'dots',
    ...range(totalPages - BOUNDARY_PAGES + 1, totalPages),
  ];
}
