import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { type ReactNode, useState } from 'react';

import type { ApiError } from '../api/client';
import { matchCountText } from '../utils/match-count';
import { formatSelectionCounter } from '../utils/table-text';
import { EmptyState } from './EmptyState';
import { ResourceErrorAlert } from './ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from './TablePreferences';

/** The parts of a TanStack Query result the table reads. */
export interface ResourceQuery<Item> {
  data: Item[] | undefined;
  error: ApiError | null;
  isPending: boolean;
  isFetching: boolean;
  refetch: () => Promise<unknown>;
}

/** Saves an edited cell, for columns that have an editConfig. */
export interface InlineEdit<Item> {
  submitEdit: TableProps.SubmitEditFunction<Item>;
  ariaLabels: Pick<
    TableProps.AriaLabels<Item>,
    'activateEditLabel' | 'cancelEditLabel' | 'submitEditLabel'
  >;
}

export interface ResourceTableProps<Item> {
  /** The plural name, for example "Pipes". Labels use it in lower case. */
  title: string;
  /** What the labels call the resources, for a name that the title in lower case would spoil. */
  resourceLabel?: string;
  query: ResourceQuery<Item>;
  columnDefinitions: TableProps.ColumnDefinition<Item>[];
  /** Unique per row. */
  getKey: (item: Item) => string;
  /** Names the row for screen readers. */
  getName: (item: Item) => string;
  /** The texts the search box looks through. */
  getSearchTexts: (item: Item) => string[];
  emptyTitle: string;
  emptyDescription: string;
  /** The button of the empty table, usually the same as the primary action. */
  emptyAction?: ReactNode;
  /** The buttons after Refresh, given the selected row. Wrap several in a SpaceBetween. */
  renderActions?: (selected: Item | undefined) => ReactNode;
  /** Rows can be selected when the actions need one. */
  isSelectable?: boolean;
  /** For a table of a page that has no refresh button, such as a part of one resource. */
  hidesRefresh?: boolean;
  /** For a short list whose rows can be moved: all rows stand on one page. */
  hidesPages?: boolean;
  /** "container" for a table inside a page with its own heading, such as a tab. */
  variant?: 'full-page' | 'container';
  /** Sorts the first column from high to low at first, for a table that starts with the newest. */
  isDescending?: boolean;
  description?: ReactNode;
  info?: ReactNode;
  /** Extra filters, shown next to the search box. */
  filters?: ReactNode;
  /** The order the table opens in; the first column, ascending, without it. */
  defaultSorting?: { columnId: string; isDescending: boolean };
  inlineEdit?: InlineEdit<Item>;
}

/** The plural of an acronym, such as "APIs". */
const PLURAL_ACRONYM = /^[A-Z]{2,}s$/;

function isAcronym(word: string): boolean {
  return (word.length > 1 && word === word.toUpperCase()) || PLURAL_ACRONYM.test(word);
}

/** The title for running text: lower case, except acronyms such as "API", "AWS" or "APIs". */
function toResourceLabel(title: string): string {
  return title
    .split(' ')
    .map((word) => (isAcronym(word) ? word : word.toLowerCase()))
    .join(' ');
}

/** The console's resource list: search, sorting, pages, preferences, refresh and row actions. */
export function ResourceTable<Item>({
  title,
  resourceLabel = toResourceLabel(title),
  query,
  columnDefinitions,
  getKey,
  getName,
  getSearchTexts,
  emptyTitle,
  emptyDescription,
  emptyAction,
  renderActions,
  isSelectable = false,
  hidesRefresh = false,
  hidesPages = false,
  variant = 'full-page',
  isDescending = false,
  description,
  info,
  filters,
  defaultSorting,
  inlineEdit,
}: ResourceTableProps<Item>) {
  const isFullPage = variant === 'full-page';
  const { data: resources, error, isPending, isFetching, refetch } = query;
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const defaultSortingColumn =
    columnDefinitions.find((column) => column.id === defaultSorting?.columnId) ??
    columnDefinitions[0];

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(resources ?? [], {
      filtering: {
        filteringFunction: (item, filteringText) => {
          const searchText = filteringText.trim().toLowerCase();
          return getSearchTexts(item).some((text) => text.toLowerCase().includes(searchText));
        },
        empty: (
          <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description={`No ${resourceLabel} match the search.`}
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: hidesPages ? undefined : { pageSize },
      sorting: defaultSortingColumn
        ? {
            defaultState: {
              sortingColumn: defaultSortingColumn,
              isDescending: defaultSorting?.isDescending ?? isDescending,
            },
          }
        : {},
      selection: { trackBy: getKey },
    });
  // The collection keeps the object selected before a refetch, so the actions get the row's
  // current data, or nothing once the row is gone
  const selection = collectionProps.selectedItems?.[0];
  const selectedKey = selection === undefined ? undefined : getKey(selection);
  const selectedItem =
    selectedKey === undefined
      ? undefined
      : resources?.find((resource) => getKey(resource) === selectedKey);

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel={resourceLabel}
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions}
        variant={variant}
        stickyHeader={isFullPage}
        resizableColumns
        wrapLines
        {...(isSelectable ? { selectionType: 'single' as const } : {})}
        trackBy={getKey}
        loading={isPending}
        // "No queues" would be wrong when the list could not be read
        empty={
          error && !resources ? (
            <EmptyState
              title={`Could not load ${resourceLabel}`}
              description="The message above says why."
            />
          ) : (
            collectionProps.empty
          )
        }
        loadingText={`Loading ${resourceLabel}`}
        enableKeyboardNavigation
        submitEdit={inlineEdit?.submitEdit}
        ariaLabels={{
          ...inlineEdit?.ariaLabels,
          selectionGroupLabel: `${title} selection`,
          itemSelectionLabel: (_selection, item) => `Select ${getName(item)}`,
          tableLabel: title,
        }}
        header={
          <Header
            variant={isFullPage ? 'awsui-h1-sticky' : 'h2'}
            counter={
              resources && formatSelectionCounter(resources.length, selectedItem !== undefined)
            }
            description={description}
            info={info}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                {!hidesRefresh && (
                  <Button
                    iconName="refresh"
                    ariaLabel={`Refresh ${resourceLabel}`}
                    loading={isFetching && !isPending}
                    onClick={() => void refetch()}
                  />
                )}
                {renderActions?.(selectedItem)}
              </SpaceBetween>
            }
          >
            {title}
          </Header>
        }
        filter={
          // A select with an inline label is higher than the search box
          <SpaceBetween direction="horizontal" size="xs" alignItems="end">
            <TextFilter
              {...filterProps}
              filteringPlaceholder={`Find ${resourceLabel}`}
              filteringAriaLabel={`Find ${resourceLabel}`}
              countText={matchCountText(filteredItemsCount)}
            />
            {filters}
          </SpaceBetween>
        }
        pagination={
          !hidesPages && (
            <Pagination
              {...paginationProps}
              ariaLabels={{
                nextPageLabel: 'Next page',
                previousPageLabel: 'Previous page',
                pageLabel: (pageNumber) => `Page ${pageNumber}`,
              }}
            />
          )
        }
        preferences={
          // The page size is the only preference
          !hidesPages && (
            <TablePreferences
              pageSize={pageSize}
              resourceLabel={resourceLabel}
              onPageSizeChange={setPageSize}
            />
          )
        }
      />
    </SpaceBetween>
  );
}
