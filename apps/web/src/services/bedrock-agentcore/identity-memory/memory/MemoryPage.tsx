import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { formatDateTime } from '../../../../utils/format';
import { currentSelection } from '../../components/current-selection';
import { DeleteResourcesModal } from '../components/DeleteResourcesModal';
import { HowItWorks } from '../components/HowItWorks';
import { StatusCell } from '../components/StatusCell';
import {
  formatList,
  formatOptional,
  formatStrategyType,
  formatUtcOffset,
  isMemoryChanging,
  memoryStatus,
} from '../identity-memory-format';
import { identityMemoryPaths } from '../identity-memory-paths';
import { useDeleteMemories, useMemories } from '../identity-memory-queries';
import type { Memory } from '../identity-memory-types';
import { matchCountText } from '../../../../utils/match-count';

const CREATE_LABEL = 'Create memory';

function strategyTypes(memory: Memory): string {
  return formatList([
    ...new Set(memory.strategies.map((strategy) => formatStrategyType(strategy.type))),
  ]);
}

function columns(): TableProps.ColumnDefinition<Memory>[] {
  const offset = formatUtcOffset();
  return [
    {
      id: 'id',
      header: 'Memory ID',
      cell: (memory) => (
        <RouterLink href={identityMemoryPaths.memoryDetails(memory.id)}>{memory.id}</RouterLink>
      ),
      sortingField: 'id',
      isRowHeader: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (memory) => <StatusCell status={memoryStatus(memory.status)} />,
      sortingField: 'status',
    },
    { id: 'managedBy', header: 'Managed by', cell: (memory) => formatOptional(memory.managedBy) },
    { id: 'strategy', header: 'Strategy', cell: strategyTypes },
    {
      id: 'eventExpiryDays',
      header: 'Event expiration (days)',
      cell: (memory) => formatOptional(memory.eventExpiryDays),
      sortingField: 'eventExpiryDays',
    },
    {
      id: 'description',
      header: 'Description',
      cell: (memory) => formatOptional(memory.description),
    },
    {
      id: 'createdAt',
      header: `Creation time (UTC${offset})`,
      cell: (memory) => formatDateTime(memory.createdAt),
      sortingField: 'createdAt',
    },
    {
      id: 'updatedAt',
      header: `Last updated (UTC${offset})`,
      cell: (memory) => formatDateTime(memory.updatedAt),
      sortingField: 'updatedAt',
    },
  ];
}

function matchesMemory(memory: Memory, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [memory.id, memory.name, memory.description ?? '', memory.status ?? ''].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

/** Memory, from 11-memory.html. The six metric columns are left out (no CloudWatch metrics). */
export function MemoryPage() {
  const navigate = useNavigate();
  const { data: memories, error, isPending, isFetching, refetch } = useMemories();
  const deleteMemories = useDeleteMemories();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingMemory, setDeletingMemory] = useState<Memory | null>(null);

  function openCreateForm(): void {
    navigate(identityMemoryPaths.createMemory);
  }

  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } =
    useCollection(memories ?? [], {
      filtering: {
        filteringFunction: matchesMemory,
        empty: (
          <Box textAlign="center" color="inherit" padding={{ vertical: 'm' }}>
            <Box variant="strong" color="inherit">
              No memories found
            </Box>
          </Box>
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No memory matches the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'createdAt' }, isDescending: true },
      },
      pagination: { pageSize },
      selection: { trackBy: 'id' },
    });
  const [selected] = currentSelection(memories, collectionProps.selectedItems, ({ id }) => id);
  // A memory that is being created, updated or deleted cannot be changed
  const canChange = selected !== undefined && !isMemoryChanging(selected.status);

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Memory" />}>
          Memory
        </Header>
      }
    >
      <SpaceBetween size="l">
        <HowItWorks
          steps={[
            {
              title: 'Create a memory resource',
              description:
                'Create Memory to help agents learn over time. Memory stores short-term events and long-term memory records (if configured), allowing agents to remember conversations and provide personalized responses.',
              action: (
                <div>
                  <Button onClick={openCreateForm}>{CREATE_LABEL}</Button>
                </div>
              ),
            },
            {
              title: 'Integrate it within an agent to invoke',
              description:
                'Integrate the memory within your agent code using the memory ARN to retain context, knowledge, and user preferences across sessions.',
            },
            {
              title: 'Assess performance using observability',
              description:
                'Monitor metrics, sessions, traces, and spans to see how your memory resource is performing.',
            },
          ]}
        />
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="memories"
            onRetry={() => void refetch()}
          />
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={columns()}
          variant="container"
          resizableColumns
          selectionType="single"
          trackBy="id"
          loading={isPending}
          loadingText="Loading memories"
          ariaLabels={{
            selectionGroupLabel: 'Memory selection',
            itemSelectionLabel: (_selection, memory) => `Select ${memory.id}`,
            tableLabel: 'Memory',
          }}
          header={
            <Header
              counter={`(${memories?.length ?? 0})`}
              info={<InfoLink topic="Memory" />}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh memories"
                    loading={isFetching && !isPending}
                    onClick={() => void refetch()}
                  />
                  <Button
                    disabled={!canChange}
                    onClick={() =>
                      selected && navigate(identityMemoryPaths.editMemory(selected.id))
                    }
                  >
                    Edit
                  </Button>
                  <Button disabled={!canChange} onClick={() => setDeletingMemory(selected ?? null)}>
                    Delete
                  </Button>
                  <Button variant="primary" onClick={openCreateForm}>
                    {CREATE_LABEL}
                  </Button>
                </SpaceBetween>
              }
            >
              Memory
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find resources"
              filteringAriaLabel="Find resources"
              countText={matchCountText(filteredItemsCount)}
            />
          }
          pagination={<Pagination {...paginationProps} />}
          preferences={
            <TablePreferences
              pageSize={pageSize}
              resourceLabel="memories"
              onPageSizeChange={setPageSize}
            />
          }
        />
      </SpaceBetween>
      {deletingMemory && (
        <DeleteResourcesModal
          resources={[{ key: deletingMemory.id, name: deletingMemory.name || deletingMemory.id }]}
          labels={['memory', 'memories']}
          title="Memory"
          isDeleting={deleteMemories.isPending}
          deleteResources={(ids) => deleteMemories.mutateAsync(ids)}
          onDismiss={() => setDeletingMemory(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </ContentLayout>
  );
}
