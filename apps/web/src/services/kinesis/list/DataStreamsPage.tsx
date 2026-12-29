import type { TableProps } from '@cloudscape-design/components/table';

import { ResourceTable } from '../../../components/ResourceTable';
import { useDataStreams } from '../kinesis-queries';
import type { DataStream } from '../kinesis-types';

const COLUMNS: TableProps.ColumnDefinition<DataStream>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (stream) => stream.name,
    sortingField: 'name',
    isRowHeader: true,
  },
  { id: 'status', header: 'Status', cell: (stream) => stream.status, sortingField: 'status' },
  {
    id: 'capacityMode',
    header: 'Capacity mode',
    cell: (stream) => (stream.capacityMode === 'ON_DEMAND' ? 'On-demand' : 'Provisioned'),
    sortingField: 'capacityMode',
  },
];

export function DataStreamsPage() {
  const query = useDataStreams();
  return (
    <ResourceTable
      title="Data streams"
      query={query}
      columnDefinitions={COLUMNS}
      getKey={(stream) => stream.arn}
      getName={(stream) => stream.name}
      getSearchTexts={(stream) => [stream.name]}
      emptyTitle="No data streams"
      emptyDescription="There are no data streams to display."
    />
  );
}
