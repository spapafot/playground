import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { matchCountText } from '../../../utils/match-count';
import { formatSelectionCounter } from '../../../utils/table-text';
import { DEFAULT_EVENT_BUS_NAME, eventbridgePaths } from '../eventbridge-paths';
import { useEventBuses } from '../eventbridge-queries';
import type { EventBusSummary } from '../eventbridge-types';
import { DeleteEventBusModal } from './DeleteEventBusModal';
import { useEventBusDeleteState } from './use-event-bus-delete-state';

const RESOURCE_LABEL = 'event buses';
const INITIAL_PAGE_SIZE = 50;

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<EventBusSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (eventBus) => (
      <RouterLink href={eventbridgePaths.eventBus(eventBus.name)}>{eventBus.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'arn',
    header: 'ARN',
    cell: (eventBus) => <CopyableValue label="ARN" value={eventBus.arn} />,
    sortingField: 'arn',
  },
  {
    id: 'description',
    header: 'Description',
    cell: (eventBus) => eventBus.description ?? EMPTY_VALUE,
    sortingField: 'description',
  },
];

function matchesName(eventBus: EventBusSummary, filteringText: string): boolean {
  return eventBus.name.toLowerCase().includes(filteringText.trim().toLowerCase());
}

export function EventBusListPage() {
  const { data: eventBuses, error, isPending, isFetching, refetch } = useEventBuses();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(INITIAL_PAGE_SIZE);
  const [wrapLines, setWrapLines] = useState(true);
  // Kept apart from the selection, which is gone as soon as the list no longer has the bus
  const [busToDelete, setBusToDelete] = useState<string | null>(null);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(eventBuses ?? [], {
      filtering: {
        filteringFunction: matchesName,
        // The default bus always exists, so the list is only empty while it fails to load
        empty: (
          <EmptyState title="No event buses" description="There are no event buses to display." />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No event buses match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'name' },
    });

  // The selection keeps the row as it was, so the bus is looked up in the current list
  const selectedName = collectionProps.selectedItems?.[0]?.name;
  const selectedEventBus = eventBuses?.find(({ name }) => name === selectedName);
  const deleteState = useEventBusDeleteState(selectedEventBus?.name);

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
        variant="full-page"
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        selectionType="single"
        trackBy="name"
        wrapLines={wrapLines}
        loading={isPending}
        loadingText="Loading event buses"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Event bus selection',
          itemSelectionLabel: (_selection, eventBus) => `Select ${eventBus.name}`,
          tableLabel: 'Event buses',
        }}
        header={
          <Header
            variant="h1"
            counter={formatSelectionCounter(
              eventBuses?.length ?? 0,
              selectedEventBus !== undefined,
            )}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh event buses"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={deleteState.isDisabled}
                  disabledReason={deleteState.disabledReason}
                  onClick={() => setBusToDelete(selectedEventBus?.name ?? null)}
                >
                  Delete
                </Button>
                <Button
                  onClick={() =>
                    navigate(
                      eventbridgePaths.sendEvents(selectedEventBus?.name ?? DEFAULT_EVENT_BUS_NAME),
                    )
                  }
                >
                  Send events
                </Button>
                <Button variant="primary" onClick={() => navigate(eventbridgePaths.createEventBus)}>
                  Create event bus
                </Button>
              </SpaceBetween>
            }
          >
            Event buses
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find event buses"
            filteringAriaLabel="Find event buses"
            countText={matchCountText(filteredItemsCount)}
          />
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
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
            wrapLines={{ value: wrapLines, onChange: setWrapLines }}
          />
        }
      />
      {busToDelete !== null && (
        <DeleteEventBusModal
          eventBusName={busToDelete}
          onDismiss={() => setBusToDelete(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
