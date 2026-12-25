import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { eventbridgePaths } from '../eventbridge-paths';
import { AUTHORIZATION_TYPE_LABELS } from './connection-form-model';
import { DeauthorizeConnectionModal } from './DeauthorizeConnectionModal';
import { IntegrationStatus } from './IntegrationStatus';
import { useConnections, useDeleteConnection } from './integration-queries';
import type { ConnectionSummary } from './integration-types';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ConnectionSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ name }) => <RouterLink href={eventbridgePaths.connection(name)}>{name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ state }) => <IntegrationStatus state={state} />,
    sortingField: 'state',
  },
  {
    id: 'authorization',
    header: 'Authorization type',
    cell: ({ authorizationType }) =>
      authorizationType ? AUTHORIZATION_TYPE_LABELS[authorizationType] : EMPTY_VALUE,
    sortingField: 'authorizationType',
  },
  {
    id: 'created',
    header: 'Creation time',
    cell: ({ createdAt }) => formatDateTime(createdAt),
    sortingField: 'createdAt',
  },
  {
    id: 'authorized',
    header: 'Last authorized',
    cell: ({ lastAuthorizedAt }) => formatDateTime(lastAuthorizedAt),
    sortingField: 'lastAuthorizedAt',
  },
];

/** Built without a capture. */
export function ConnectionsPage() {
  const navigate = useNavigate();
  const query = useConnections();
  const deletion = useDeleteConnection();
  // Kept apart from the selection, which is gone as soon as the list no longer has the connection
  const [connectionToDelete, setConnectionToDelete] = useState<string | null>(null);
  const [connectionToDeauthorize, setConnectionToDeauthorize] = useState<string | null>(null);
  const openCreate = () => navigate(eventbridgePaths.createConnection);
  // The selection keeps the row as it was selected, so the state is read from the fresh list
  const isAuthorized = (name: string) =>
    query.data?.some((connection) => connection.name === name && connection.state === 'AUTHORIZED');

  return (
    <>
      <ResourceTable
        title="Connections"
        description="A connection holds the authorization that API destinations send with each request."
        query={query}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={({ name }) => name}
        getName={({ name }) => name}
        getSearchTexts={({ name }) => [name]}
        emptyTitle="No connections"
        emptyDescription="Create a connection before you create an API destination."
        emptyAction={<Button onClick={openCreate}>Create connection</Button>}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected || !isAuthorized(selected.name)}
              onClick={() => setConnectionToDeauthorize(selected?.name ?? null)}
            >
              Deauthorize
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && navigate(eventbridgePaths.editConnection(selected.name))}
            >
              Edit
            </Button>
            <Button
              disabled={!selected}
              onClick={() => setConnectionToDelete(selected?.name ?? null)}
            >
              Delete
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Create connection
            </Button>
          </SpaceBetween>
        )}
      />
      {connectionToDeauthorize !== null && (
        <DeauthorizeConnectionModal
          name={connectionToDeauthorize}
          onDismiss={() => setConnectionToDeauthorize(null)}
        />
      )}
      {connectionToDelete !== null && (
        <DeleteResourceModal
          resourceType="connection"
          name={connectionToDelete}
          deletion={deletion}
          variables={connectionToDelete}
          onDismiss={() => setConnectionToDelete(null)}
        >
          API destinations that use it can no longer send requests.
        </DeleteResourceModal>
      )}
    </>
  );
}
