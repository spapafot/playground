import Button from '@cloudscape-design/components/button';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { ResourceListPage } from '../components/ResourceListPage';
import { formatRelativeTime } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import {
  useDeleteNetworkConnector,
  useNetworkConnectors,
  type NetworkConnectorSummary,
} from './network-connectors-api';
import { NetworkConnectorState } from './NetworkConnectorState';

/** The API's type, as the console names it. */
export const CONNECTOR_TYPE_LABEL = 'VPC egress';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<NetworkConnectorSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (item) => (
      <RouterLink href={lambdaPaths.networkConnector(item.name)}>{item.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  { id: 'id', header: 'ID', cell: (item) => item.id, sortingField: 'id' },
  { id: 'type', header: 'Type', cell: () => CONNECTOR_TYPE_LABEL },
  {
    id: 'state',
    header: 'State',
    cell: (item) => <NetworkConnectorState state={item.state} />,
    sortingField: 'state',
  },
  {
    id: 'latestVersion',
    header: 'Latest version',
    cell: (item) => item.latestVersion ?? EMPTY_VALUE,
    sortingField: 'latestVersion',
  },
  {
    id: 'lastModified',
    header: 'Last modified',
    cell: (item) => formatRelativeTime(item.lastModified),
    sortingField: 'lastModified',
  },
];

/** Side navigation > Network connectors. */
export function NetworkConnectorListPage() {
  const query = useNetworkConnectors();
  const deleteConnector = useDeleteNetworkConnector();
  const [deleting, setDeleting] = useState<NetworkConnectorSummary | null>(null);
  return (
    <>
      <ResourceListPage
        title="Network connectors"
        description="A network connector sends the outbound traffic of MicroVMs and Web Functions through your VPC."
        resourceLabel="network connectors"
        query={query}
        columns={COLUMN_DEFINITIONS}
        rowId={(item) => item.name}
        searchText={(item) => `${item.name} ${item.id} ${item.state}`}
        defaultSortingField="name"
        createLabel="Create network connector"
        createHref={lambdaPaths.createNetworkConnector}
        rowActions={(selected) => (
          <Button disabled={!selected} onClick={() => setDeleting(selected ?? null)}>
            Delete
          </Button>
        )}
      />
      {deleting && (
        <DeleteResourceModal
          resourceType="network connector"
          name={deleting.name}
          resourceKey={deleting.name}
          mutation={deleteConnector}
          onDismiss={() => setDeleting(null)}
        />
      )}
    </>
  );
}
