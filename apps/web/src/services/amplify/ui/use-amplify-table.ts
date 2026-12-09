import { useState, type ReactNode } from 'react';

import {
  nextSort,
  pageSlice,
  sortItems,
  totalPageCount,
  type SortValue,
  type TableSort,
} from './table-state';

export type AmplifyTableLook = 'tanstack' | 'mrt';
export type AmplifyTableSelection = 'single' | 'multi';

export interface AmplifyTableColumn<Item> {
  id: string;
  /** Plain text: it also names the column's sort button and resizer. */
  header: string;
  /** Inline content after the header text, for example an info link. */
  headerInfo?: ReactNode;
  cell: (item: Item) => ReactNode;
  /** Makes the column sortable. Missing values (null, undefined, '') sort last. */
  sortValue?: (item: Item) => SortValue;
  /** Starting width in pixels. Without it the column shares the free width. */
  width?: number;
}

export interface AmplifyTableProps<Item> {
  /**
   * Which of the console's two table builds to copy: "tanstack" is Amplify UI's Table (branch
   * settings, deployments, redirects), "mrt" is mantine-react-table (notifications, access logs,
   * alarms).
   */
  look: AmplifyTableLook;
  columns: readonly AmplifyTableColumn<Item>[];
  items: readonly Item[];
  getRowId: (item: Item) => string;
  selection?: AmplifyTableSelection;
  /** The selected row ids. Controlled when given; the table keeps its own state otherwise. */
  selectedIds?: readonly string[];
  onSelectionChange?: (selectedIds: string[]) => void;
  /** Names a row in its select control ("Select <label>"). Defaults to "row <number>". */
  getRowLabel?: (item: Item) => string;
  /** Shown when there are no items. Defaults to "No records to display". */
  emptyText?: ReactNode;
  loading?: boolean;
  loadingText?: string;
  pageSizeOptions?: readonly number[];
  /** The mrt look's "Rows per page" select. Defaults to true; the console's alarm table has none. */
  showRowsPerPage?: boolean;
  /** Rows per page at first. Defaults to 15 (tanstack) or 10 (mrt), as on the saved pages. */
  defaultPageSize?: number;
  defaultSort?: TableSort;
  ariaLabel: string;
}

export const DEFAULT_PAGE_SIZE_OPTIONS: readonly number[] = [5, 10, 15, 20, 25, 30, 50, 100];
export const DEFAULT_PAGE_SIZE: Readonly<Record<AmplifyTableLook, number>> = {
  tanstack: 15,
  mrt: 10,
};
export const DEFAULT_EMPTY_TEXT = 'No records to display';
export const DEFAULT_LOADING_TEXT = 'Loading';

function initialWidths<Item>(columns: readonly AmplifyTableColumn<Item>[]): Record<string, number> {
  const widths: Record<string, number> = {};
  for (const column of columns) {
    if (column.width !== undefined) {
      widths[column.id] = column.width;
    }
  }
  return widths;
}

/** Client-side sorting, paging, column widths and selection, shared by both table looks. */
export function useAmplifyTable<Item>(props: AmplifyTableProps<Item>) {
  const { columns, items, getRowId, selection, selectedIds, onSelectionChange, look } = props;
  const [sort, setSort] = useState<TableSort | undefined>(props.defaultSort);
  const [pageSize, setPageSizeState] = useState(props.defaultPageSize ?? DEFAULT_PAGE_SIZE[look]);
  const [requestedPage, setRequestedPage] = useState(1);
  const [widths, setWidths] = useState(() => initialWidths(columns));
  const [ownSelection, setOwnSelection] = useState<readonly string[]>([]);

  const sortColumn = sort ? columns.find((column) => column.id === sort.columnId) : undefined;
  const sortedItems =
    sort && sortColumn?.sortValue
      ? sortItems(items, sortColumn.sortValue, sort.direction)
      : [...items];
  const totalPages = totalPageCount(sortedItems.length, pageSize);
  // A page past the end (after a delete or a filter) shows the last page instead.
  const currentPage = Math.min(requestedPage, totalPages);
  const pageItems = pageSlice(sortedItems, currentPage, pageSize);

  const selected = selectedIds ?? ownSelection;
  const selectedSet = new Set(selected);
  const pageIds = pageItems.map(getRowId);
  const selectedOnPage = pageIds.filter((id) => selectedSet.has(id)).length;

  function changeSelection(ids: string[]): void {
    if (selectedIds === undefined) {
      setOwnSelection(ids);
    }
    onSelectionChange?.(ids);
  }

  return {
    sort,
    currentPage,
    totalPages,
    pageSize,
    pageItems,
    widths,
    isSelected: (id: string) => selectedSet.has(id),
    allOnPageSelected: pageIds.length > 0 && selectedOnPage === pageIds.length,
    someOnPageSelected: selectedOnPage > 0 && selectedOnPage < pageIds.length,
    toggleSort(columnId: string): void {
      setSort(nextSort(sort, columnId));
      setRequestedPage(1);
    },
    setPage(page: number): void {
      setRequestedPage(Math.min(Math.max(page, 1), totalPages));
    },
    setPageSize(size: number): void {
      setPageSizeState(size);
      setRequestedPage(1);
    },
    setColumnWidth(columnId: string, width: number): void {
      setWidths((current) => ({ ...current, [columnId]: width }));
    },
    toggleRow(id: string): void {
      if (selection === 'single') {
        changeSelection([id]);
        return;
      }
      changeSelection(
        selectedSet.has(id)
          ? selected.filter((selectedId) => selectedId !== id)
          : [...selected, id],
      );
    },
    /** Selects every row of the page, or clears them when all are already selected. */
    toggleAllOnPage(): void {
      const pageIdSet = new Set(pageIds);
      const others = selected.filter((id) => !pageIdSet.has(id));
      const allSelected = pageIds.length > 0 && selectedOnPage === pageIds.length;
      changeSelection(allSelected ? others : [...others, ...pageIds]);
    },
  };
}

export type AmplifyTableModel<Item> = ReturnType<typeof useAmplifyTable<Item>>;
