import type { TableProps } from '@cloudscape-design/components/table';

import { ResourceTable } from '../../../components/ResourceTable';
import { useHostedZones } from '../route53-queries';
import type { HostedZone } from '../route53-types';

const COLUMNS: TableProps.ColumnDefinition<HostedZone>[] = [
  {
    id: 'name',
    header: 'Hosted zone name',
    cell: (zone) => zone.name,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'type',
    header: 'Type',
    cell: (zone) => (zone.isPrivate ? 'Private' : 'Public'),
    sortingField: 'isPrivate',
  },
  {
    id: 'recordCount',
    header: 'Record count',
    cell: (zone) => zone.recordCount,
    sortingField: 'recordCount',
  },
  {
    id: 'description',
    header: 'Description',
    cell: (zone) => zone.description ?? '-',
    sortingField: 'description',
  },
  { id: 'id', header: 'Hosted zone ID', cell: (zone) => zone.id, sortingField: 'id' },
];

export function HostedZonesPage() {
  const query = useHostedZones();
  return (
    <ResourceTable
      title="Hosted zones"
      query={query}
      columnDefinitions={COLUMNS}
      getKey={(zone) => zone.id}
      getName={(zone) => zone.name}
      getSearchTexts={(zone) => [zone.name, zone.id, zone.description ?? '']}
      emptyTitle="No hosted zones"
      emptyDescription="There are no hosted zones to display."
    />
  );
}
