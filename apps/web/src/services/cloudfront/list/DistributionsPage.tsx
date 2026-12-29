import type { TableProps } from '@cloudscape-design/components/table';

import { ResourceTable } from '../../../components/ResourceTable';
import { useDistributions } from '../cloudfront-queries';
import type { Distribution } from '../cloudfront-types';

const COLUMNS: TableProps.ColumnDefinition<Distribution>[] = [
  {
    id: 'id',
    header: 'ID',
    cell: (distribution) => distribution.id,
    sortingField: 'id',
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    cell: (distribution) => distribution.description ?? '-',
    sortingField: 'description',
  },
  {
    id: 'domainName',
    header: 'Domain name',
    cell: (distribution) => distribution.domainName,
    sortingField: 'domainName',
  },
  {
    id: 'status',
    header: 'Status',
    cell: (distribution) => (distribution.isEnabled ? 'Enabled' : 'Disabled'),
    sortingField: 'isEnabled',
  },
];

export function DistributionsPage() {
  const query = useDistributions();
  return (
    <ResourceTable
      title="Distributions"
      query={query}
      columnDefinitions={COLUMNS}
      getKey={(distribution) => distribution.id}
      getName={(distribution) => distribution.id}
      getSearchTexts={(distribution) => [
        distribution.id,
        distribution.domainName,
        distribution.description ?? '',
      ]}
      emptyTitle="No distributions"
      emptyDescription="There are no distributions to display."
    />
  );
}
