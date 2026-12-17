import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { EndpointModal } from './EndpointModal';
import { useDeletePlatformEndpoint, usePlatformEndpoints } from './mobile-push-queries';
import type { PlatformEndpoint } from './mobile-push-types';

type OpenModal =
  { kind: 'create' } | { kind: 'edit' | 'delete'; endpoint: PlatformEndpoint } | null;

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<PlatformEndpoint>[] = [
  {
    id: 'id',
    header: 'Endpoint ID',
    cell: ({ id }) => id,
    sortingField: 'id',
    isRowHeader: true,
  },
  { id: 'token', header: 'Token', cell: ({ token }) => token, sortingField: 'token' },
  {
    id: 'status',
    header: 'Status',
    cell: ({ enabled }) => (
      <StatusIndicator type={enabled ? 'success' : 'stopped'}>
        {enabled ? 'Enabled' : 'Disabled'}
      </StatusIndicator>
    ),
    sortingField: 'enabled',
  },
  {
    id: 'userData',
    header: 'User data',
    cell: ({ userData }) => userData || EMPTY_VALUE,
    sortingField: 'userData',
  },
];

export function EndpointsTable({ applicationArn }: { applicationArn: string }) {
  const query = usePlatformEndpoints(applicationArn);
  const deletion = useDeletePlatformEndpoint(applicationArn);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const closeModal = () => setOpenModal(null);

  return (
    <>
      <ResourceTable
        title="Endpoints"
        variant="container"
        query={query}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={({ arn }) => arn}
        getName={({ token }) => token}
        getSearchTexts={({ id, token, userData }) => [id, token, userData]}
        emptyTitle="No endpoints"
        emptyDescription="Add a device with Create application endpoint."
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'edit', endpoint: selected })}
            >
              Edit
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'delete', endpoint: selected })}
            >
              Delete
            </Button>
            <Button onClick={() => setOpenModal({ kind: 'create' })}>
              Create application endpoint
            </Button>
          </SpaceBetween>
        )}
      />
      {openModal?.kind === 'create' && (
        <EndpointModal applicationArn={applicationArn} onDismiss={closeModal} />
      )}
      {openModal?.kind === 'edit' && (
        <EndpointModal
          applicationArn={applicationArn}
          endpoint={openModal.endpoint}
          onDismiss={closeModal}
        />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteResourceModal
          resourceType="application endpoint"
          name={openModal.endpoint.id}
          deletion={deletion}
          variables={openModal.endpoint.arn}
          onDismiss={closeModal}
        />
      )}
    </>
  );
}
