import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import type { UseQueryResult } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { matchCountText } from '../../../utils/match-count';
import { formatSelectionCounter } from '../../../utils/table-text';

type ListQuery<Item> = Pick<
  UseQueryResult<readonly Item[], ApiError>,
  'data' | 'error' | 'isPending' | 'isFetching' | 'refetch'
>;

interface S3ResourceTableProps<Item> {
  title: string;
  /** Plural and lower case, for example "access points". */
  resourceLabel: string;
  query: ListQuery<Item>;
  columnDefinitions: TableProps.ColumnDefinition<Item>[];
  /** Unique text of a row; it also names the row's selection control. */
  itemKey: (item: Item) => string;
  /** Text the filter searches. The row's key by default. */
  searchText?: (item: Item) => string;
  filterPlaceholder: string;
  description?: ReactNode;
  infoTopic?: string;
  /**
   * The buttons after the refresh button, in their own horizontal SpaceBetween. Rows can be
   * selected when renderActions is given.
   */
  renderActions?: (selectedItem: Item | undefined) => ReactNode;
  emptyDescription: string;
  emptyAction?: ReactNode;
  defaultSortingField?: string;
  /** Sorts the newest first, for lists ordered by date. */
  isSortedDescending?: boolean;
  /** A control beside the text filter, for example a status select. */
  filterControl?: ReactNode;
  /** More items wait on another page, so the count reads "(100+)". */
  hasMoreItems?: boolean;
}

function formatCounter(totalCount: number, hasSelection: boolean, hasMoreItems: boolean): string {
  const counter = formatSelectionCounter(totalCount, hasSelection);
  return hasMoreItems ? counter.replace(/\)$/, '+)') : counter;
}

/**
 * The console's S3 list: a container table with one selectable row, a text filter, paging and
 * preferences. The S3 areas beside general purpose buckets share it.
 */
export function S3ResourceTable<Item>({
  title,
  resourceLabel,
  query,
  columnDefinitions,
  itemKey,
  searchText = itemKey,
  filterPlaceholder,
  description,
  infoTopic,
  renderActions,
  emptyDescription,
  emptyAction,
  defaultSortingField,
  isSortedDescending = false,
  filterControl,
  hasMoreItems = false,
}: S3ResourceTableProps<Item>) {
  const { data: allItems, error, isPending, isFetching, refetch } = query;
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(allItems ?? [], {
      filtering: {
        filteringFunction: (item, filteringText) =>
          searchText(item).toLowerCase().includes(filteringText.trim().toLowerCase()),
        empty: (
          <EmptyState
            title={`No ${resourceLabel}`}
            description={emptyDescription}
            action={emptyAction}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description={`No ${resourceLabel} match the filter.`}
            action={
              <Button formAction="none" onClick={() => actions.setFiltering('')}>
                Clear filter
              </Button>
            }
          />
        ),
      },
      pagination: { pageSize },
      sorting: defaultSortingField
        ? {
            defaultState: {
              sortingColumn: { sortingField: defaultSortingField },
              isDescending: isSortedDescending,
            },
          }
        : {},
      selection: { trackBy: itemKey },
    });
  const selectedRow = collectionProps.selectedItems?.[0];
  // The selection keeps the row as it was when selected; a refresh may have changed the item
  const selectedItem =
    selectedRow && allItems?.find((item) => itemKey(item) === itemKey(selectedRow));
  const totalCount = allItems?.length ?? 0;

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
        selectionType={renderActions ? 'single' : undefined}
        trackBy={itemKey}
        loading={isPending}
        loadingText={`Loading ${resourceLabel}`}
        enableKeyboardNavigation
        wrapLines
        ariaLabels={{
          selectionGroupLabel: `${title} selection`,
          itemSelectionLabel: (_selection, item) => `Select ${itemKey(item)}`,
          tableLabel: title,
        }}
        header={
          <Header
            variant="h2"
            counter={formatCounter(totalCount, selectedItem !== undefined, hasMoreItems)}
            info={infoTopic ? <InfoLink topic={infoTopic} /> : undefined}
            description={description}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  formAction="none"
                  ariaLabel={`Refresh ${resourceLabel}`}
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                {renderActions?.(selectedItem)}
              </SpaceBetween>
            }
          >
            {title}
          </Header>
        }
        filter={
          <SpaceBetween direction="horizontal" size="xs">
            <TextFilter
              {...filterProps}
              filteringPlaceholder={filterPlaceholder}
              filteringAriaLabel={filterPlaceholder}
              countText={matchCountText(filteredItemsCount)}
            />
            {filterControl}
          </SpaceBetween>
        }
        pagination={
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: 'Next page',
              previousPageLabel: 'Previous page',
              pageLabel: (pageNumber) => `Page ${pageNumber}`,
            }}
          />
        }
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={resourceLabel}
            onPageSizeChange={setPageSize}
          />
        }
      />
    </SpaceBetween>
  );
}
