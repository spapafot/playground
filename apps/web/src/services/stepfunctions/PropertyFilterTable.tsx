import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { type ReactNode, useState } from 'react';

import { EmptyState } from '../../components/EmptyState';
import { ResourceErrorAlert } from '../../components/ResourceErrorAlert';
import type { ResourceQuery } from '../../components/ResourceTable';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../components/TablePreferences';
import { useEc2Collection } from '../ec2/components/use-ec2-collection';
import { PAGINATION_LABELS } from './pagination-labels';

interface FilteredColumn<Row> extends TableProps.ColumnDefinition<Row> {
  /** The name of the column in the filter. Its key is the member of the row with the text. */
  filter?: { key: keyof Row & string; label: string };
}

interface PropertyFilterTableProps<Row> {
  /** The plural name, for example "Aliases". Labels use it in lower case. */
  title: string;
  query: Pick<ResourceQuery<Row>, 'error' | 'isPending' | 'isFetching' | 'refetch'>;
  rows: readonly Row[] | undefined;
  columns: readonly FilteredColumn<Row>[];
  getKey: (row: Row) => string;
  selectionType: 'single' | 'multi';
  /** The column that the table is sorted by at first, from high to low. */
  newestFirstBy: string;
  emptyTitle: string;
  emptyDescription: string;
  emptyAction?: ReactNode;
  /** The buttons after Refresh. */
  renderActions: (selected: Row[]) => ReactNode;
  /** More filters, next to the property filter. */
  filters?: ReactNode;
  /** Under the table, for example how to load more. */
  footer?: ReactNode;
}

/** The tables of a state machine's tabs, which share their filter, header and texts. */
export function PropertyFilterTable<Row>({
  title,
  query,
  rows,
  columns,
  getKey,
  selectionType,
  newestFirstBy,
  emptyTitle,
  emptyDescription,
  emptyAction,
  renderActions,
  filters,
  footer,
}: PropertyFilterTableProps<Row>) {
  const label = title.toLowerCase();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [filteringProperties] = useState(() =>
    columns.flatMap(({ filter }) =>
      filter
        ? [
            {
              key: filter.key,
              propertyLabel: filter.label,
              groupValuesLabel: `${filter.label} values`,
            },
          ]
        : [],
    ),
  );
  const sortingColumn = columns.find(({ id }) => id === newestFirstBy);
  const { items, collectionProps, propertyFilterProps, paginationProps } = useEc2Collection(rows, {
    filteringProperties,
    filteringPlaceholder: `Filter ${label} by property or value`,
    empty: <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />,
    trackBy: getKey,
    pageSize,
    defaultSorting: sortingColumn && { sortingColumn, isDescending: true },
  });
  const selected = collectionProps.selectedItems;

  return (
    <SpaceBetween size="m">
      {query.error && (
        <ResourceErrorAlert
          error={query.error}
          resourceLabel={label}
          onRetry={() => void query.refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columns}
        trackBy={getKey}
        selectionType={selectionType}
        resizableColumns
        wrapLines
        enableKeyboardNavigation
        loading={query.isPending}
        loadingText={`Loading ${label}`}
        empty={
          // "No aliases" would be wrong when the list could not be read
          query.error && !rows ? (
            <EmptyState
              title={`Could not load ${label}`}
              description="The message above says why."
            />
          ) : (
            collectionProps.empty
          )
        }
        ariaLabels={{
          selectionGroupLabel: `${title} selection`,
          allItemsSelectionLabel: () => `Select all ${label}`,
          itemSelectionLabel: (_selection, row) => `Select ${getKey(row)}`,
          tableLabel: title,
        }}
        header={
          <Header
            variant="h2"
            counter={
              rows &&
              (selected.length > 0 ? `(${selected.length}/${rows.length})` : `(${rows.length})`)
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel={`Refresh ${label}`}
                  loading={query.isFetching && !query.isPending}
                  onClick={() => void query.refetch()}
                />
                {renderActions(selected)}
              </SpaceBetween>
            }
          >
            {title}
          </Header>
        }
        filter={<PropertyFilter {...propertyFilterProps} customControl={filters} />}
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={label}
            onPageSizeChange={setPageSize}
          />
        }
        footer={footer}
      />
    </SpaceBetween>
  );
}
