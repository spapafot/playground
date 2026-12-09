import {
  Button,
  Loader,
  Pagination,
  SelectField,
  Table,
  TableBody,
  TableCell,
  TableFoot,
  TableHead,
  TableRow,
} from '@aws-amplify/ui-react';
import { useId, type ReactNode } from 'react';

import { Icon, type IconName } from './Icon';
import { pageRange, type SortDirection, type TableSort } from './table-state';
import { ColumnResizer, SelectAllCheckbox } from './TableParts';
import {
  DEFAULT_EMPTY_TEXT,
  DEFAULT_LOADING_TEXT,
  DEFAULT_PAGE_SIZE_OPTIONS,
  useAmplifyTable,
  type AmplifyTableColumn,
  type AmplifyTableModel,
  type AmplifyTableProps,
} from './use-amplify-table';

type AriaSort = 'ascending' | 'descending' | 'none';

function columnSortDirection(sort: TableSort | undefined, columnId: string): SortDirection | null {
  return sort?.columnId === columnId ? sort.direction : null;
}

function ariaSort(direction: SortDirection | null): AriaSort {
  return direction ?? 'none';
}

function rowLabel<Item>(props: AmplifyTableProps<Item>, item: Item, rowNumber: number): string {
  return `Select ${props.getRowLabel ? props.getRowLabel(item) : `row ${rowNumber}`}`;
}

/** The loading or empty row that spans the whole table. */
function stateContent<Item>(props: AmplifyTableProps<Item>): ReactNode {
  if (props.loading) {
    return (
      <div className="playground-amplify-table__state" role="status">
        <Loader />
        <span>{props.loadingText ?? DEFAULT_LOADING_TEXT}</span>
      </div>
    );
  }
  if (props.items.length === 0) {
    return (
      <div className="playground-amplify-table__state">{props.emptyText ?? DEFAULT_EMPTY_TEXT}</div>
    );
  }
  return null;
}

function RowSelectInput<Item>({
  props,
  model,
  item,
  rowNumber,
  radioName,
}: {
  props: AmplifyTableProps<Item>;
  model: AmplifyTableModel<Item>;
  item: Item;
  rowNumber: number;
  radioName: string;
}) {
  const id = props.getRowId(item);
  return (
    <input
      type={props.selection === 'single' ? 'radio' : 'checkbox'}
      name={props.selection === 'single' ? radioName : undefined}
      aria-label={rowLabel(props, item, rowNumber)}
      checked={model.isSelected(id)}
      onChange={() => model.toggleRow(id)}
    />
  );
}

/* ---------------------------------------------------------------- tanstack look */

/** The console shows one down triangle on an unsorted column; a sorted one is drawn darker. */
const TANSTACK_SORT_ICONS: Readonly<Record<AriaSort, IconName>> = {
  none: 'caret-down',
  ascending: 'caret-up',
  descending: 'caret-down',
};

function TanstackHeaderCell<Item>({
  column,
  model,
}: {
  column: AmplifyTableColumn<Item>;
  model: AmplifyTableModel<Item>;
}) {
  const direction = columnSortDirection(model.sort, column.id);
  return (
    <TableCell
      as="th"
      aria-sort={column.sortValue ? ariaSort(direction) : undefined}
      style={{ width: model.widths[column.id] }}
    >
      <div className="playground-amplify-tanstack__header-cell">
        <span className="amplify-amplifyTanstackTable__header">
          {column.header}
          {column.headerInfo}
        </span>
        {column.sortValue && (
          <Button
            className="amplify-sortButtonTheme"
            size="small"
            aria-label={`${column.header} Column sorter`}
            onClick={() => model.toggleSort(column.id)}
          >
            <Icon name={TANSTACK_SORT_ICONS[ariaSort(direction)]} size={24} />
          </Button>
        )}
      </div>
      <ColumnResizer
        className="amplify-resizerTheme"
        header={column.header}
        width={model.widths[column.id]}
        onResize={(width) => model.setColumnWidth(column.id, width)}
      />
    </TableCell>
  );
}

function TanstackTable<Item>({
  props,
  model,
}: {
  props: AmplifyTableProps<Item>;
  model: AmplifyTableModel<Item>;
}) {
  const radioName = useId();
  const state = stateContent(props);
  const columnCount = props.columns.length + (props.selection ? 1 : 0);
  return (
    <div className="amplify-amplifyTanstackTable">
      <Table aria-label={props.ariaLabel}>
        <TableHead>
          <TableRow className="amplify-amplifyTanstackTable__headerRow">
            {props.selection && (
              <TableCell as="th" className="playground-amplify-tanstack__selection-cell">
                {props.selection === 'multi' && (
                  <SelectAllCheckbox
                    checked={model.allOnPageSelected}
                    indeterminate={model.someOnPageSelected}
                    onChange={model.toggleAllOnPage}
                  />
                )}
              </TableCell>
            )}
            {props.columns.map((column) => (
              <TanstackHeaderCell key={column.id} column={column} model={model} />
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {state ? (
            <TableRow>
              <TableCell colSpan={columnCount}>{state}</TableCell>
            </TableRow>
          ) : (
            model.pageItems.map((item, index) => {
              const id = props.getRowId(item);
              const rowNumber = (model.currentPage - 1) * model.pageSize + index + 1;
              return (
                <TableRow
                  key={id}
                  className="amplify-amplifyTanstackTable__row"
                  data-selected={model.isSelected(id) ? '' : undefined}
                >
                  {props.selection && (
                    <TableCell className="playground-amplify-tanstack__selection-cell">
                      <RowSelectInput
                        props={props}
                        model={model}
                        item={item}
                        rowNumber={rowNumber}
                        radioName={radioName}
                      />
                    </TableCell>
                  )}
                  {props.columns.map((column) => (
                    <TableCell key={column.id}>{column.cell(item)}</TableCell>
                  ))}
                </TableRow>
              );
            })
          )}
        </TableBody>
        <TableFoot>
          <TableRow>
            <TableCell colSpan={columnCount}>
              <div className="playground-amplify-tanstack__footer">
                <span aria-hidden="true">Rows per page</span>
                <SelectField
                  className="playground-amplify-tanstack__page-size"
                  label="Rows per page"
                  labelHidden
                  value={String(model.pageSize)}
                  onChange={(event) => model.setPageSize(Number(event.target.value))}
                >
                  {(props.pageSizeOptions ?? DEFAULT_PAGE_SIZE_OPTIONS).map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </SelectField>
                <Pagination
                  currentPage={model.currentPage}
                  totalPages={model.totalPages}
                  siblingCount={1}
                  onNext={() => model.setPage(model.currentPage + 1)}
                  onPrevious={() => model.setPage(model.currentPage - 1)}
                  onChange={(newPage) => model.setPage(newPage ?? 1)}
                />
              </div>
            </TableCell>
          </TableRow>
        </TableFoot>
      </Table>
    </div>
  );
}

/* ---------------------------------------------------------------- mrt look */

const MRT_SORT_ICONS: Readonly<Record<AriaSort, IconName>> = {
  none: 'arrow-up-down',
  ascending: 'arrow-up',
  descending: 'arrow-down',
};

function mrtSortLabel(header: string, direction: SortDirection | null): string {
  return direction ? `Sorted by ${header} ${direction}` : `Sort by ${header} ascending`;
}

function MrtHeaderCell<Item>({
  column,
  model,
  isLast,
}: {
  column: AmplifyTableColumn<Item>;
  model: AmplifyTableModel<Item>;
  isLast: boolean;
}) {
  const direction = columnSortDirection(model.sort, column.id);
  return (
    <th
      aria-sort={column.sortValue ? ariaSort(direction) : undefined}
      style={{ width: model.widths[column.id] }}
    >
      <div className="playground-amplify-mrt__header-cell">
        <span className="playground-amplify-mrt__header-label">
          {column.header}
          {column.headerInfo}
        </span>
        {column.sortValue && (
          <button
            type="button"
            className="playground-amplify-mrt__sort"
            aria-label={mrtSortLabel(column.header, direction)}
            data-sorted={direction ? '' : undefined}
            onClick={() => model.toggleSort(column.id)}
          >
            <Icon name={MRT_SORT_ICONS[ariaSort(direction)]} size={14} />
          </button>
        )}
      </div>
      {!isLast && (
        <ColumnResizer
          className="playground-amplify-mrt__resizer"
          header={column.header}
          width={model.widths[column.id]}
          onResize={(width) => model.setColumnWidth(column.id, width)}
        />
      )}
    </th>
  );
}

function MrtPagination({ model }: { model: AmplifyTableModel<unknown> }) {
  const { currentPage, totalPages } = model;
  const isFirst = currentPage === 1;
  const isLast = currentPage === totalPages;
  return (
    <nav className="playground-amplify-mrt__pagination" aria-label="Pagination">
      <button
        type="button"
        className="playground-amplify-mrt__page"
        aria-label="First page"
        disabled={isFirst}
        onClick={() => model.setPage(1)}
      >
        <Icon name="chevrons-left" size={16} />
      </button>
      <button
        type="button"
        className="playground-amplify-mrt__page"
        aria-label="Previous page"
        disabled={isFirst}
        onClick={() => model.setPage(currentPage - 1)}
      >
        <Icon name="chevron-left" size={16} />
      </button>
      {pageRange(currentPage, totalPages).map((page, index) =>
        page === 'dots' ? (
          <span key={`dots-${index}`} className="playground-amplify-mrt__dots" aria-hidden="true">
            …
          </span>
        ) : (
          <button
            key={page}
            type="button"
            className="playground-amplify-mrt__page"
            aria-label={`Page ${page}`}
            aria-current={page === currentPage ? 'page' : undefined}
            onClick={() => model.setPage(page)}
          >
            {page}
          </button>
        ),
      )}
      <button
        type="button"
        className="playground-amplify-mrt__page"
        aria-label="Next page"
        disabled={isLast}
        onClick={() => model.setPage(currentPage + 1)}
      >
        <Icon name="chevron-right" size={16} />
      </button>
      <button
        type="button"
        className="playground-amplify-mrt__page"
        aria-label="Last page"
        disabled={isLast}
        onClick={() => model.setPage(totalPages)}
      >
        <Icon name="chevrons-right" size={16} />
      </button>
    </nav>
  );
}

function MrtTable<Item>({
  props,
  model,
}: {
  props: AmplifyTableProps<Item>;
  model: AmplifyTableModel<Item>;
}) {
  const radioName = useId();
  const state = stateContent(props);
  const columnCount = props.columns.length + (props.selection ? 1 : 0);
  const lastIndex = props.columns.length - 1;
  return (
    <div className="playground-amplify-mrt">
      <div className="playground-amplify-mrt__scroll">
        <table className="playground-amplify-mrt__table" aria-label={props.ariaLabel}>
          <thead>
            <tr>
              {props.selection && (
                <th data-selection-cell="">
                  {props.selection === 'multi' && (
                    <SelectAllCheckbox
                      checked={model.allOnPageSelected}
                      indeterminate={model.someOnPageSelected}
                      onChange={model.toggleAllOnPage}
                    />
                  )}
                </th>
              )}
              {props.columns.map((column, index) => (
                <MrtHeaderCell
                  key={column.id}
                  column={column}
                  model={model}
                  isLast={index === lastIndex}
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {state ? (
              <tr>
                <td colSpan={columnCount}>{state}</td>
              </tr>
            ) : (
              model.pageItems.map((item, index) => {
                const id = props.getRowId(item);
                const rowNumber = (model.currentPage - 1) * model.pageSize + index + 1;
                return (
                  <tr key={id} data-selected={model.isSelected(id) ? '' : undefined}>
                    {props.selection && (
                      <td data-selection-cell="">
                        <RowSelectInput
                          props={props}
                          model={model}
                          item={item}
                          rowNumber={rowNumber}
                          radioName={radioName}
                        />
                      </td>
                    )}
                    {props.columns.map((column) => (
                      <td key={column.id}>{column.cell(item)}</td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <div className="playground-amplify-mrt__toolbar">
        {props.showRowsPerPage !== false && (
          <label className="playground-amplify-mrt__rows-per-page">
            Rows per page
            <span className="playground-amplify-mrt__select-wrapper">
              <select
                className="playground-amplify-mrt__select"
                value={model.pageSize}
                onChange={(event) => model.setPageSize(Number(event.target.value))}
              >
                {(props.pageSizeOptions ?? DEFAULT_PAGE_SIZE_OPTIONS).map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
              <span className="playground-amplify-mrt__select-icon">
                <Icon name="chevron-down" size={16} />
              </span>
            </span>
          </label>
        )}
        {/* Mantine's pager shows from one page up and draws nothing for an empty table */}
        {props.items.length > 0 && <MrtPagination model={model} />}
      </div>
    </div>
  );
}

/**
 * A client-side sorted and paged table in one of the console's two looks. Columns can be
 * resized with the mouse (or the arrow keys on the focused handle); rows can be selected.
 */
export function AmplifyTable<Item>(props: AmplifyTableProps<Item>) {
  const model = useAmplifyTable(props);
  return props.look === 'tanstack' ? (
    <TanstackTable props={props} model={model} />
  ) : (
    <MrtTable props={props} model={model} />
  );
}
