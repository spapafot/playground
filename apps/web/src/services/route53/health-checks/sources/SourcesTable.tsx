import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../../config';
import { useDeleteSource, useHealthCheckSources } from '../../health-checks-queries';
import type { HealthCheckSource } from '../../route53-types';
import { CreateSourceModal } from './CreateSourceModal';
import { SourceStatus } from './SourceStatus';

const CREATE_LABEL = 'Create health check source';

function sourceName({ name, id }: HealthCheckSource): string {
  return name ?? id;
}

const COLUMNS: TableProps.ColumnDefinition<HealthCheckSource>[] = [
  {
    id: 'id',
    header: 'ID',
    cell: ({ id }) => id,
    sortingField: 'id',
    isRowHeader: true,
  },
  { id: 'name', header: 'Name', cell: ({ name }) => name ?? EMPTY_VALUE, sortingField: 'name' },
  {
    id: 'status',
    header: 'Status',
    cell: (source) => <SourceStatus source={source} />,
    sortingField: 'status',
  },
  { id: 'vpc', header: 'VPC', cell: ({ vpcId }) => vpcId, sortingField: 'vpcId' },
  {
    id: 'subnets',
    header: 'Subnets',
    cell: ({ subnets }) => subnets.map(({ subnetId }) => subnetId).join(', '),
  },
  {
    id: 'securityGroups',
    header: 'Security groups',
    cell: ({ subnets }) =>
      [...new Set(subnets.flatMap(({ securityGroupIds }) => securityGroupIds))].join(', ') ||
      EMPTY_VALUE,
  },
];

/** The sources of health checks for private endpoints. Built without a capture. */
export function SourcesTable() {
  const query = useHealthCheckSources();
  const deletion = useDeleteSource();
  const [isCreating, setIsCreating] = useState(false);
  // The refreshed list drops the deleted source before the dialog closes
  const [deleted, setDeleted] = useState<HealthCheckSource | null>(null);
  return (
    <>
      <ResourceTable
        title="Health check sources"
        query={query}
        columnDefinitions={COLUMNS}
        getKey={({ id }) => id}
        getName={sourceName}
        getSearchTexts={({ id, name, vpcId, status, subnets }) => [
          id,
          name ?? '',
          vpcId,
          status,
          ...subnets.map(({ subnetId }) => subnetId),
        ]}
        emptyTitle="No health check sources"
        emptyDescription="A health check of a private endpoint needs a source in the VPC that can reach it."
        emptyAction={<Button onClick={() => setIsCreating(true)}>{CREATE_LABEL}</Button>}
        isSelectable
        variant="container"
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => selected && setDeleted(selected)}>
              Delete
            </Button>
            <Button variant="primary" onClick={() => setIsCreating(true)}>
              {CREATE_LABEL}
            </Button>
          </SpaceBetween>
        )}
      />
      {isCreating && <CreateSourceModal onDismiss={() => setIsCreating(false)} />}
      {deleted && (
        <DeleteResourceModal
          resourceType="health check source"
          name={sourceName(deleted)}
          deletion={deletion}
          variables={deleted.id}
          onDismiss={() => setDeleted(null)}
        >
          Health checks that use it can&apos;t reach their endpoint any more.
        </DeleteResourceModal>
      )}
    </>
  );
}
