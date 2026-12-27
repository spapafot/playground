import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { RuntimeStatus } from '../components/RuntimeStatus';
import { DEFAULT_ENDPOINT_NAME, isTransitional } from '../runtime-format';
import { useAgentRuntimeEndpoints } from '../runtime-queries';
import type { AgentRuntimeEndpoint } from '../runtime-types';
import { AddEndpointModal, DeleteEndpointModal, EditEndpointModal } from './EndpointModals';

interface EndpointsTableProps {
  agentRuntimeId: string;
  latestVersion: string;
}

/**
 * Built without a capture. DEFAULT is managed by the service and follows the latest version, so
 * it cannot be selected; an endpoint that is still changing cannot be edited or deleted (the
 * emulator answers 409).
 */
export function EndpointsTable({ agentRuntimeId, latestVersion }: EndpointsTableProps) {
  const {
    data: endpoints,
    error,
    isPending,
    isFetching,
    refetch,
  } = useAgentRuntimeEndpoints(agentRuntimeId);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  // Kept apart from the selection, which the refreshed list can change before the dialog is done
  const [editing, setEditing] = useState<AgentRuntimeEndpoint | null>(null);
  const [deletingName, setDeletingName] = useState<string | null>(null);
  const selected = (endpoints ?? []).find((endpoint) => endpoint.name === selectedName);
  const canChange = Boolean(selected) && !isTransitional(selected?.status ?? null);

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="endpoints"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        items={endpoints ?? []}
        trackBy="name"
        variant="container"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedName(detail.selectedItems[0]?.name ?? null)}
        isItemDisabled={(endpoint) => endpoint.name === DEFAULT_ENDPOINT_NAME}
        loading={isPending}
        loadingText="Loading endpoints"
        ariaLabels={{
          selectionGroupLabel: 'Endpoint selection',
          itemSelectionLabel: (_selection, endpoint) => `Select ${endpoint.name}`,
          tableLabel: 'Endpoints',
        }}
        empty={<EmptyState title="No endpoints" description="This agent has no endpoints." />}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: (endpoint: AgentRuntimeEndpoint) => endpoint.name,
            isRowHeader: true,
          },
          {
            id: 'status',
            header: 'Status',
            cell: (endpoint) => <RuntimeStatus status={endpoint.status} />,
          },
          {
            id: 'liveVersion',
            header: 'Live version',
            cell: (endpoint) => endpoint.liveVersion ?? EMPTY_VALUE,
          },
          {
            id: 'targetVersion',
            header: 'Target version',
            cell: (endpoint) => endpoint.targetVersion ?? EMPTY_VALUE,
          },
          {
            id: 'description',
            header: 'Description',
            cell: (endpoint) => endpoint.description ?? EMPTY_VALUE,
          },
          {
            id: 'updatedAt',
            header: 'Last updated',
            cell: (endpoint) => formatDateTime(endpoint.updatedAt),
          },
        ]}
        header={
          <Header
            counter={`(${endpoints?.length ?? 0})`}
            description="The DEFAULT endpoint always serves the latest version."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh endpoints"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  ariaLabel="Delete endpoint"
                  disabled={!canChange}
                  onClick={() => setDeletingName(selectedName)}
                >
                  Delete
                </Button>
                <Button
                  ariaLabel="Edit endpoint"
                  disabled={!canChange}
                  onClick={() => setEditing(selected ?? null)}
                >
                  Edit
                </Button>
                <Button variant="primary" onClick={() => setIsAdding(true)}>
                  Add endpoint
                </Button>
              </SpaceBetween>
            }
          >
            Endpoints
          </Header>
        }
      />
      {isAdding && (
        <AddEndpointModal
          agentRuntimeId={agentRuntimeId}
          latestVersion={latestVersion}
          onDismiss={() => setIsAdding(false)}
        />
      )}
      {editing && (
        <EditEndpointModal
          agentRuntimeId={agentRuntimeId}
          endpoint={editing}
          latestVersion={latestVersion}
          onDismiss={() => setEditing(null)}
        />
      )}
      {deletingName !== null && (
        <DeleteEndpointModal
          agentRuntimeId={agentRuntimeId}
          endpointName={deletingName}
          onDismiss={() => setDeletingName(null)}
          onDeleted={() => {
            setDeletingName(null);
            setSelectedName(null);
          }}
        />
      )}
    </SpaceBetween>
  );
}
