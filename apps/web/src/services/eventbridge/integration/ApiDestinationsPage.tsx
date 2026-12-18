import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { eventbridgePaths } from '../eventbridge-paths';
import { IntegrationStatus } from './IntegrationStatus';
import { useApiDestinations, useDeleteApiDestination } from './integration-queries';
import type { ApiDestinationSummary } from './integration-types';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ApiDestinationSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ name }) => (
      <RouterLink href={eventbridgePaths.apiDestination(name)}>{name}</RouterLink>
    ),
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
    id: 'endpoint',
    header: 'Invocation endpoint',
    cell: ({ endpoint }) => endpoint,
    sortingField: 'endpoint',
  },
  {
    id: 'method',
    header: 'HTTP method',
    cell: ({ httpMethod }) => httpMethod,
    sortingField: 'httpMethod',
  },
  {
    id: 'connection',
    header: 'Connection',
    cell: ({ connectionName }) => (
      <RouterLink href={eventbridgePaths.connection(connectionName)}>{connectionName}</RouterLink>
    ),
    sortingField: 'connectionName',
  },
  {
    id: 'created',
    header: 'Creation time',
    cell: ({ createdAt }) => formatDateTime(createdAt),
    sortingField: 'createdAt',
  },
];

/** Built without a capture. */
export function ApiDestinationsPage() {
  const navigate = useNavigate();
  const query = useApiDestinations();
  const deletion = useDeleteApiDestination();
  // Kept apart from the selection, which is gone as soon as the list no longer has it
  const [destinationToDelete, setDestinationToDelete] = useState<string | null>(null);
  const openCreate = () => navigate(eventbridgePaths.createApiDestination);

  return (
    <>
      <ResourceTable
        title="API destinations"
        description="An API destination is an HTTPS endpoint that rules can send events to."
        query={query}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={({ name }) => name}
        getName={({ name }) => name}
        getSearchTexts={({ name, endpoint, connectionName }) => [name, endpoint, connectionName]}
        emptyTitle="No API destinations"
        emptyDescription="Create an API destination to send events to an HTTPS endpoint."
        emptyAction={<Button onClick={openCreate}>Create API destination</Button>}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() =>
                selected && navigate(eventbridgePaths.editApiDestination(selected.name))
              }
            >
              Edit
            </Button>
            <Button
              disabled={!selected}
              onClick={() => setDestinationToDelete(selected?.name ?? null)}
            >
              Delete
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Create API destination
            </Button>
          </SpaceBetween>
        )}
      />
      {destinationToDelete !== null && (
        <DeleteResourceModal
          resourceType="API destination"
          name={destinationToDelete}
          deletion={deletion}
          variables={destinationToDelete}
          onDismiss={() => setDestinationToDelete(null)}
        >
          Rules that send events to it fail to deliver them.
        </DeleteResourceModal>
      )}
    </>
  );
}
