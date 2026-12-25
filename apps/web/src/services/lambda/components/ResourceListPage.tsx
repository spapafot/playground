import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import type { UseQueryResult } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { matchCountText } from '../../../utils/match-count';

interface ResourceListPageProps<Item> {
  title: string;
  description?: string;
  /** Lower-case plural for texts such as "Loading layers" and "No layers". */
  resourceLabel: string;
  query: UseQueryResult<Item[], ApiError>;
  columns: TableProps.ColumnDefinition<Item>[];
  /** A stable id per row. */
  rowId: (item: Item) => string;
  /** What the search looks at. */
  searchText: (item: Item) => string;
  /** The column sorted at first, by its sortingField. */
  defaultSortingField: string;
  createLabel?: string;
  createHref?: string;
  /** Buttons that act on the selected row, between refresh and create. */
  rowActions?: (selected: Item | undefined) => ReactNode;
}

/** The list pages of the resources in Lambda's side navigation: one full-page table each. */
export function ResourceListPage<Item>({
  title,
  description,
  resourceLabel,
  query,
  columns,
  rowId,
  searchText,
  defaultSortingField,
  createLabel,
  createHref,
  rowActions,
}: ResourceListPageProps<Item>) {
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const { data, error, isPending, isFetching, refetch } = query;
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(data ?? [], {
      filtering: {
        filteringFunction: (item, text) =>
          searchText(item).toLowerCase().includes(text.trim().toLowerCase()),
        empty: (
          <EmptyState
            title={`No ${resourceLabel}`}
            description={`There are no ${resourceLabel} to display.`}
            action={
              createHref && (
                <Button onClick={() => navigate(createHref)}>{createLabel ?? 'Create'}</Button>
              )
            }
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description={`No ${resourceLabel} match the search.`}
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: defaultSortingField } } },
      selection: { trackBy: rowId },
    });
  const [selectedItem] = collectionProps.selectedItems ?? [];
  // From the list: the selection keeps the row as it was when it was clicked
  const selected = selectedItem && data?.find((item) => rowId(item) === rowId(selectedItem));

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
        columnDefinitions={columns}
        variant="full-page"
        stickyHeader
        resizableColumns
        selectionType={rowActions ? 'single' : undefined}
        trackBy={rowId}
        loading={isPending}
        loadingText={`Loading ${resourceLabel}`}
        enableKeyboardNavigation
        ariaLabels={{
          tableLabel: title,
          selectionGroupLabel: 'Items selection',
          itemSelectionLabel: (_selection, item) => `Select ${rowId(item)}`,
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={`(${data?.length ?? 0})`}
            info={<InfoLink topic={title} />}
            description={description}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel={`Refresh ${resourceLabel}`}
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                {rowActions?.(selected)}
                {createHref && (
                  <Button variant="primary" onClick={() => navigate(createHref)}>
                    {createLabel ?? 'Create'}
                  </Button>
                )}
              </SpaceBetween>
            }
          >
            {title}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search by attributes or search by keyword"
            filteringAriaLabel={`Search ${resourceLabel}`}
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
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
