import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { matchesCountText, NoMatch, PAGINATION_LABELS } from '../groups/components/table-parts';
import { formatSourceType, sourcePath } from './operations-format';
import { useRecentEvents } from './operations-queries';
import type { OperationsEvent } from './operations-types';
import { TitleOnlyEmptyState } from './TitleOnlyEmptyState';

const RESOURCE_LABEL = 'events';

function SourceCell({ event }: { event: OperationsEvent }) {
  if (!event.sourceId) return EMPTY_VALUE;
  const path = event.sourceExists ? sourcePath(event.sourceType, event.sourceId) : null;
  return path ? <RouterLink href={path}>{event.sourceId}</RouterLink> : event.sourceId;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<OperationsEvent>[] = [
  {
    id: 'source',
    header: 'Source',
    cell: (event) => <SourceCell event={event} />,
    sortingField: 'sourceId',
    isRowHeader: true,
  },
  {
    id: 'type',
    header: 'Type',
    cell: (event) => formatSourceType(event.sourceType),
    sortingComparator: (left, right) =>
      formatSourceType(left.sourceType).localeCompare(formatSourceType(right.sourceType)),
  },
  { id: 'time', header: 'Time', cell: (event) => formatDateTime(event.date), sortingField: 'date' },
  { id: 'message', header: 'Message', cell: (event) => event.message, sortingField: 'message' },
];

function matchesEvent(event: OperationsEvent, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [
    event.sourceId ?? '',
    formatSourceType(event.sourceType),
    formatDateTime(event.date),
    event.message,
  ].some((field) => field.toLowerCase().includes(searchText));
}

/** Every source's events of the last 24 hours, the console's window (rds-operations.md). */
export function EventsPage() {
  const { data: events, error, isPending, isFetching, refetch } = useRecentEvents();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(events ?? [], {
      filtering: {
        filteringFunction: matchesEvent,
        empty: <TitleOnlyEmptyState title="No event found" />,
        noMatch: (
          <NoMatch resourceLabel={RESOURCE_LABEL} onClear={() => actions.setFiltering('')} />
        ),
      },
      pagination: { pageSize },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'date' }, isDescending: true },
      },
    });

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel={RESOURCE_LABEL}
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        variant="container"
        resizableColumns
        loading={isPending}
        loadingText="Loading events"
        ariaLabels={{ tableLabel: 'Events' }}
        header={
          <Header
            variant="h2"
            headingTagOverride="h1"
            counter={`(${events?.length ?? 0})`}
            actions={
              <Button
                iconName="refresh"
                ariaLabel="Refresh"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
            }
          >
            Events
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Filter by event"
            filteringAriaLabel="Filter by event"
            countText={matchesCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
    </SpaceBetween>
  );
}
