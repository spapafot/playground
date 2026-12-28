import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { EmptyState } from '../../../../components/EmptyState';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { formatDateTime } from '../../../../utils/format';
import { ResourceTags } from '../../components/ResourceTags';
import { readTab } from '../../components/tab-param';
import { MemoryEventsTab } from '../../memory-contents/MemoryEventsTab';
import { MemoryRecordsTab } from '../../memory-contents/MemoryRecordsTab';
import { DeleteResourcesModal } from '../components/DeleteResourcesModal';
import { ResourceNotFound } from '../components/ResourceNotFound';
import { StatusCell } from '../components/StatusCell';
import {
  formatList,
  formatOptional,
  formatStrategyType,
  isMemoryChanging,
  memoryStatus,
} from '../identity-memory-format';
import { identityMemoryPaths, MEMORY_TAB_IDS, type MemoryTabId } from '../identity-memory-paths';
import { useDeleteMemories, useMemory } from '../identity-memory-queries';
import type { Memory } from '../identity-memory-types';

function MemoryDetails({ memory }: { memory: Memory }) {
  const items: KeyValuePairsProps.Item[] = [
    { label: 'Name', value: memory.name },
    { label: 'Memory ID', value: <CopyableValue label="Memory ID" value={memory.id} /> },
    { label: 'ARN', value: <CopyableValue label="ARN" value={memory.arn} /> },
    { label: 'Status', value: <StatusCell status={memoryStatus(memory.status)} /> },
    { label: 'Description', value: formatOptional(memory.description) },
    { label: 'Event expiration (days)', value: formatOptional(memory.eventExpiryDays) },
    { label: 'Execution role', value: formatOptional(memory.executionRoleArn) },
    { label: 'Managed by', value: formatOptional(memory.managedBy) },
    { label: 'Creation time', value: formatDateTime(memory.createdAt) },
    { label: 'Last updated', value: formatDateTime(memory.updatedAt) },
    ...(memory.failureReason ? [{ label: 'Failure reason', value: memory.failureReason }] : []),
  ];
  return (
    <Container header={<Header variant="h2">Memory details</Header>}>
      <KeyValuePairs columns={3} items={items} />
    </Container>
  );
}

function StrategiesTable({ memory }: { memory: Memory }) {
  return (
    <Table
      variant="container"
      items={memory.strategies}
      trackBy="id"
      wrapLines
      ariaLabels={{ tableLabel: 'Long-term memory strategies' }}
      header={
        <Header variant="h2" counter={`(${memory.strategies.length})`}>
          Long-term memory strategies
        </Header>
      }
      empty={
        <EmptyState
          title="No strategies"
          description="This memory stores short-term events only."
        />
      }
      columnDefinitions={[
        { id: 'name', header: 'Name', cell: (strategy) => strategy.name, isRowHeader: true },
        { id: 'id', header: 'Strategy ID', cell: (strategy) => strategy.id },
        { id: 'type', header: 'Type', cell: (strategy) => formatStrategyType(strategy.type) },
        {
          id: 'namespaces',
          header: 'Namespaces',
          cell: (strategy) => (
            <Box variant="code" fontSize="body-s">
              {formatList(strategy.namespaces)}
            </Box>
          ),
        },
        {
          id: 'status',
          header: 'Status',
          cell: (strategy) => <StatusCell status={memoryStatus(strategy.status)} />,
        },
        {
          id: 'description',
          header: 'Description',
          cell: (strategy) => formatOptional(strategy.description),
        },
        {
          id: 'updatedAt',
          header: 'Last updated',
          cell: (strategy) => formatDateTime(strategy.updatedAt),
        },
      ]}
    />
  );
}

function MemoryContents({ memory }: { memory: Memory }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  return (
    <Tabs
      ariaLabel="Memory contents"
      activeTabId={readTab(searchParams, MEMORY_TAB_IDS)}
      onChange={({ detail }) =>
        navigate(identityMemoryPaths.memoryDetails(memory.id, detail.activeTabId as MemoryTabId), {
          replace: true,
        })
      }
      tabs={[
        { id: 'strategies', label: 'Strategies', content: <StrategiesTable memory={memory} /> },
        { id: 'events', label: 'Events', content: <MemoryEventsTab memoryId={memory.id} /> },
        {
          id: 'records',
          label: 'Memory records',
          content: <MemoryRecordsTab memory={memory} />,
        },
        {
          id: 'tags',
          label: 'Tags',
          content: <ResourceTags arn={memory.arn} resourceType="memory" startsOpen />,
        },
      ]}
    />
  );
}

/** Built without a capture. The page refreshes itself while the memory is changing. */
export function MemoryDetailsPage() {
  const { memoryId = '' } = useParams();
  const navigate = useNavigate();
  const { data: memory, error, isPending, refetch } = useMemory(memoryId);
  const deleteMemories = useDeleteMemories();
  const [isDeleting, setIsDeleting] = useState(false);
  const canChange = memory !== undefined && !isMemoryChanging(memory.status);

  if (isNotFound(error)) {
    return (
      <ResourceNotFound
        resourceLabel="Memory"
        id={memoryId}
        backHref={identityMemoryPaths.memory}
        backText="Go to Memory"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="memory" onRetry={() => void refetch()} />
      );
    }
    if (isPending) return <LoadingState text="Loading memory" />;
    return (
      <SpaceBetween size="l">
        <MemoryDetails memory={memory} />
        <MemoryContents memory={memory} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!canChange} onClick={() => setIsDeleting(true)}>
                Delete
              </Button>
              <Button
                disabled={!canChange}
                onClick={() => navigate(identityMemoryPaths.editMemory(memoryId))}
              >
                Edit
              </Button>
            </SpaceBetween>
          }
        >
          {memory?.name ?? memoryId}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && memory && (
        <DeleteResourcesModal
          resources={[{ key: memory.id, name: memory.name }]}
          labels={['memory', 'memories']}
          title="Memory"
          isDeleting={deleteMemories.isPending}
          deleteResources={(ids) => deleteMemories.mutateAsync(ids)}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(identityMemoryPaths.memory)}
        />
      )}
    </ContentLayout>
  );
}
