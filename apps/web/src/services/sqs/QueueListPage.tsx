import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useQueues } from '../../api/queries';
import type { QueueSummary } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { ResourceErrorAlert } from '../../components/ResourceErrorAlert';
import { RouterLink } from '../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../components/TablePreferences';
import { formatEnabled, formatIsoMinute } from '../../utils/format';
import { matchCountText } from '../../utils/match-count';
import { formatSelectionCounter } from '../../utils/table-text';
import { DeleteQueueModal, PurgeQueueModal } from './QueueConfirmationModals';
import { sqsPaths } from './sqs-paths';

const RESOURCE_LABEL = 'queues';
const PURGE_ACTION_ID = 'purge';

type OpenModal = 'none' | 'delete' | 'purge';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<QueueSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (queue) => <RouterLink href={sqsPaths.queue(queue.name)}>{queue.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  { id: 'type', header: 'Type', cell: (queue) => queue.type, sortingField: 'type' },
  {
    id: 'created',
    header: 'Created',
    cell: (queue) => formatIsoMinute(queue.createdTimestamp),
    sortingField: 'createdTimestamp',
  },
  {
    id: 'messagesAvailable',
    header: 'Messages available',
    cell: (queue) => queue.messagesAvailable,
    sortingField: 'messagesAvailable',
  },
  {
    id: 'messagesInFlight',
    header: 'Messages in flight',
    cell: (queue) => queue.messagesInFlight,
    sortingField: 'messagesInFlight',
  },
  {
    id: 'encryption',
    header: 'Encryption',
    cell: (queue) => queue.encryption,
    sortingField: 'encryption',
  },
  {
    id: 'contentBasedDeduplication',
    header: 'Content-based deduplication',
    cell: (queue) => formatEnabled(queue.contentBasedDeduplication),
  },
];

function matchesQueuePrefix(queue: QueueSummary, filteringText: string): boolean {
  return queue.name.toLowerCase().startsWith(filteringText.trim().toLowerCase());
}

export function QueueListPage() {
  const { data: queues, error, isPending, isFetching, refetch } = useQueues();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [openModal, setOpenModal] = useState<OpenModal>('none');

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(queues ?? [], {
      filtering: {
        filteringFunction: matchesQueuePrefix,
        empty: (
          <EmptyState
            title="No queues"
            description="You don't have any queues in the emulator."
            action={<Button onClick={() => navigate(sqsPaths.createQueue)}>Create queue</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No queues start with this prefix."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'name' },
    });

  // The collection keeps the row as it was when the user selected it
  const selectedName = collectionProps.selectedItems?.[0]?.name;
  const selectedQueue = queues?.find(({ name }) => name === selectedName);
  const hasSelection = selectedQueue !== undefined;
  const selectedQueueName = selectedQueue?.name ?? '';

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
        selectionType="single"
        trackBy="name"
        loading={isPending}
        loadingText="Loading queues"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Queue selection',
          itemSelectionLabel: (_selection, queue) => `Select ${queue.name}`,
          tableLabel: 'Queues',
        }}
        header={
          <Header
            variant="h1"
            counter={formatSelectionCounter(queues?.length ?? 0, hasSelection)}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh queues"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={!hasSelection}
                  onClick={() => navigate(sqsPaths.editQueue(selectedQueueName))}
                >
                  Edit
                </Button>
                <Button disabled={!hasSelection} onClick={() => setOpenModal('delete')}>
                  Delete
                </Button>
                <Button
                  disabled={!hasSelection}
                  onClick={() => navigate(sqsPaths.sendReceive(selectedQueueName))}
                >
                  Send and receive messages
                </Button>
                <ButtonDropdown
                  disabled={!hasSelection}
                  items={[{ id: PURGE_ACTION_ID, text: 'Purge' }]}
                  onItemClick={({ detail }) => {
                    if (detail.id === PURGE_ACTION_ID) {
                      setOpenModal('purge');
                    }
                  }}
                >
                  Actions
                </ButtonDropdown>
                <Button variant="primary" onClick={() => navigate(sqsPaths.createQueue)}>
                  Create queue
                </Button>
              </SpaceBetween>
            }
          >
            Queues
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search queues by prefix"
            filteringAriaLabel="Search queues by prefix"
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
          />
        }
      />
      {openModal === 'delete' && (
        <DeleteQueueModal
          queueName={selectedQueueName}
          onDismiss={() => setOpenModal('none')}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
      {openModal === 'purge' && (
        <PurgeQueueModal queueName={selectedQueueName} onDismiss={() => setOpenModal('none')} />
      )}
    </SpaceBetween>
  );
}
