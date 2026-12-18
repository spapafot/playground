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
  useCapacityProviders,
  useDeleteCapacityProvider,
  type CapacityProvider,
} from './capacity-providers-api';
import { CapacityProviderState } from './CapacityProviderState';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<CapacityProvider>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (item) => (
      <RouterLink href={lambdaPaths.capacityProvider(item.name)}>{item.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    cell: (item) => <CapacityProviderState state={item.state} />,
    sortingField: 'state',
  },
  {
    id: 'architecture',
    header: 'Architecture',
    cell: (item) => item.architecture ?? EMPTY_VALUE,
    sortingField: 'architecture',
  },
  {
    id: 'maxVCpuCount',
    header: 'Maximum vCPU count',
    cell: (item) => item.maxVCpuCount ?? EMPTY_VALUE,
    sortingField: 'maxVCpuCount',
  },
  {
    id: 'lastModified',
    header: 'Last modified',
    cell: (item) => formatRelativeTime(item.lastModified),
    sortingField: 'lastModified',
  },
];

/** Side navigation > Capacity providers. */
export function CapacityProviderListPage() {
  const query = useCapacityProviders();
  const deleteProvider = useDeleteCapacityProvider();
  const [deleting, setDeleting] = useState<CapacityProvider | null>(null);
  return (
    <>
      <ResourceListPage
        title="Capacity providers"
        description="A capacity provider runs your functions on EC2 instances in your VPC that Lambda manages for you."
        resourceLabel="capacity providers"
        query={query}
        columns={COLUMN_DEFINITIONS}
        rowId={(item) => item.name}
        searchText={(item) => `${item.name} ${item.state} ${item.architecture ?? ''}`}
        defaultSortingField="name"
        createLabel="Create capacity provider"
        createHref={lambdaPaths.createCapacityProvider}
        rowActions={(selected) => (
          <Button disabled={!selected} onClick={() => setDeleting(selected ?? null)}>
            Delete
          </Button>
        )}
      />
      {deleting && (
        <DeleteResourceModal
          resourceType="capacity provider"
          name={deleting.name}
          resourceKey={deleting.name}
          mutation={deleteProvider}
          onDismiss={() => setDeleting(null)}
        />
      )}
    </>
  );
}
