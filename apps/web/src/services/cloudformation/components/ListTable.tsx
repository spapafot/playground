import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { type ReactNode, useState } from 'react';

import type { ApiError } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { matchCountText } from '../../../utils/match-count';
import { PAGINATION_LABELS } from './pagination-labels';

/** The parts of a query that the table reads. Leave out what plain data doesn't have. */
export interface ListSource<Item> {
  data: Item[] | undefined;
  error?: ApiError | null;
  isPending?: boolean;
  isFetching?: boolean;
  refetch?: () => Promise<unknown>;
}

interface ListTableProps<Item> {
  title: string;
  /** The items in running text, for example "change sets". */
  label: string;
  source: ListSource<Item>;
  columns: TableProps.ColumnDefinition<Item>[];
  getKey: (item: Item) => string;
  /** The texts that the search looks through. */
  getSearchTexts: (item: Item) => (string | null)[];
  searchPlaceholder: string;
  emptyTitle: string;
  emptyDescription: string;
  description?: ReactNode;
  actions?: ReactNode;
  /** Adds the radio buttons. The parent keeps the key, and looks the item up in its own data. */
  selection?: { selectedKey: string | null; onSelect: (key: string) => void };
  defaultSorting?: { columnId: string; isDescending: boolean };
  /** "h1" for the table that is the page. */
  headingTag?: 'h1' | 'h2';
  /** For a small table without the cog of the console. */
  hidesPreferences?: boolean;
}

/** A searchable table inside a page of the console, such as the resources of a stack. */
export function ListTable<Item>({
  title,
  label,
  source,
  columns,
  getKey,
  getSearchTexts,
  searchPlaceholder,
  emptyTitle,
  emptyDescription,
  description,
  actions: headerActions,
  selection,
  defaultSorting,
  headingTag = 'h2',
  hidesPreferences = false,
}: ListTableProps<Item>) {
  const { data, error = null, isPending = false, isFetching = false, refetch } = source;
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const sortingColumn = columns.find(({ id }) => id === defaultSorting?.columnId) ?? columns[0];
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(data ?? [], {
      filtering: {
        filteringFunction: (item, text) =>
          getSearchTexts(item).some((value) =>
            value?.toLowerCase().includes(text.trim().toLowerCase()),
          ),
        empty: <EmptyState title={emptyTitle} description={emptyDescription} />,
        noMatch: (
          <EmptyState
            title="No matches"
            description={`No ${label} match the search.`}
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: sortingColumn
        ? {
            defaultState: { sortingColumn, isDescending: defaultSorting?.isDescending ?? false },
          }
        : {},
    });

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel={label} onRetry={() => void refetch?.()} />
      )}
      <Table<Item>
        {...collectionProps}
        items={items}
        columnDefinitions={columns}
        trackBy={getKey}
        resizableColumns
        wrapLines
        enableKeyboardNavigation
        loading={isPending}
        loadingText={`Loading ${label}`}
        // An empty table would be wrong when the list could not be read
        empty={
          error && !data ? (
            <EmptyState
              title={`Could not load ${label}`}
              description="The message above says why."
            />
          ) : (
            collectionProps.empty
          )
        }
        {...(selection && {
          selectionType: 'single' as const,
          selectedItems: (data ?? []).filter((item) => getKey(item) === selection.selectedKey),
          onSelectionChange: ({ detail }) => {
            const [selected] = detail.selectedItems;
            if (selected) selection.onSelect(getKey(selected));
          },
        })}
        ariaLabels={{
          tableLabel: title,
          selectionGroupLabel: `${title} selection`,
          itemSelectionLabel: (_selection, item) => `Select ${getSearchTexts(item)[0] ?? ''}`,
        }}
        header={
          <Header
            variant={headingTag}
            counter={data && `(${data.length})`}
            description={description}
            actions={
              (headerActions || refetch) && (
                <SpaceBetween direction="horizontal" size="xs">
                  {headerActions}
                  {refetch && (
                    <Button
                      iconName="refresh"
                      ariaLabel={`Refresh ${label}`}
                      loading={isFetching && !isPending}
                      onClick={() => void refetch()}
                    />
                  )}
                </SpaceBetween>
              )
            }
          >
            {title}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={searchPlaceholder}
            filteringAriaLabel={searchPlaceholder}
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          hidesPreferences ? undefined : (
            <TablePreferences
              pageSize={pageSize}
              resourceLabel={label}
              onPageSizeChange={setPageSize}
            />
          )
        }
      />
    </SpaceBetween>
  );
}
