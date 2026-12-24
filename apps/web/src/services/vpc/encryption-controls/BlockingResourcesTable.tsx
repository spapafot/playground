import type { TableProps } from '@cloudscape-design/components/table';

import { ResourceTable } from '../../../components/ResourceTable';
import { formatValue } from '../../ec2/ec2-format';
import type { EncryptionBlockingResource } from './encryption-controls-api';
import { useEncryptionBlockingResources } from './encryption-controls-queries';

const COLUMNS: TableProps.ColumnDefinition<EncryptionBlockingResource>[] = [
  {
    id: 'id',
    header: 'Resource ID',
    cell: (resource) => resource.id,
    sortingField: 'id',
    isRowHeader: true,
  },
  {
    id: 'type',
    header: 'Resource type',
    cell: (resource) => formatValue(resource.type),
    sortingField: 'type',
  },
  {
    id: 'description',
    header: 'Description',
    cell: (resource) => formatValue(resource.description),
  },
];

/** The resources of the VPC that cannot encrypt their traffic. */
export function BlockingResourcesTable({ encryptionControlId }: { encryptionControlId: string }) {
  return (
    <ResourceTable
      title="Blocking resources"
      variant="container"
      description="Resources in the VPC that cannot encrypt their traffic. AWS asks you to replace them before you turn on Enforce mode."
      query={useEncryptionBlockingResources(encryptionControlId)}
      columnDefinitions={COLUMNS}
      getKey={(resource) => resource.id}
      getName={(resource) => resource.id}
      getSearchTexts={(resource) => [resource.id, resource.type ?? '', resource.description ?? '']}
      emptyTitle="No blocking resources"
      emptyDescription="Every resource in the VPC can encrypt its traffic."
    />
  );
}
