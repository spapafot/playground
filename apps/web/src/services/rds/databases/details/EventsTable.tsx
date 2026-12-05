import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE } from '../../../../components/TablePreferences';
import { formatDateTime } from '../../../../utils/format';
import type { DatabaseKind } from '../../rds-paths';
import { useDatabaseEvents } from '../databases-queries';
import type { RdsEvent } from '../databases-types';

function matchesEvent(event: RdsEvent, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [event.message, formatDateTime(event.date)].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

/** "Recent events" of a DB instance or cluster, newest first (built without a capture). */
export function EventsTable({ kind, id }: { kind: DatabaseKind; id: string }) {
  const { data: events, error, isPending, isFetching, refetch } = useDatabaseEvents(kind, id);
  const { items, actions, collectionProps, filterProps, paginationProps } = useCollection(
    events ?? [],
    {
      filtering: {
        filteringFunction: matchesEvent,
        empty: (
          <EmptyState title="No events" description="There are no events in the last 14 days." />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No events match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize: DEFAULT_PAGE_SIZE },
    },
  );

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="events" onRetry={() => void refetch()} />
    );
  }

  return (
    <Table
      {...collectionProps}
      items={items}
      loading={isPending}
      loadingText="Loading events"
      variant="container"
      header={
        <Header
          counter={events ? `(${events.length})` : undefined}
          actions={
            <Button
              iconName="refresh"
              ariaLabel="Refresh events"
              loading={isFetching && !isPending}
              onClick={() => void refetch()}
            />
          }
        >
          Recent events
        </Header>
      }
      filter={
        <TextFilter
          {...filterProps}
          filteringPlaceholder="Filter events"
          filteringAriaLabel="Filter events"
        />
      }
      pagination={<Pagination {...paginationProps} />}
      columnDefinitions={[
        {
          id: 'time',
          header: 'Time',
          cell: (event) => formatDateTime(event.date),
        },
        {
          id: 'message',
          header: 'System notes',
          cell: (event) => event.message,
          isRowHeader: true,
        },
      ]}
    />
  );
}
