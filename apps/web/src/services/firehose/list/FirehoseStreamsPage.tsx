import type { TableProps } from '@cloudscape-design/components/table';

import { ResourceTable } from '../../../components/ResourceTable';
import { useFirehoseStreams } from '../firehose-queries';
import type { FirehoseStream } from '../firehose-types';

const COLUMNS: TableProps.ColumnDefinition<FirehoseStream>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (stream) => stream.name,
    sortingField: 'name',
    isRowHeader: true,
  },
];

export function FirehoseStreamsPage() {
  const query = useFirehoseStreams();
  return (
    <ResourceTable
      title="Firehose streams"
      resourceLabel="Firehose streams"
      query={query}
      columnDefinitions={COLUMNS}
      getKey={(stream) => stream.name}
      getName={(stream) => stream.name}
      getSearchTexts={(stream) => [stream.name]}
      emptyTitle="No Firehose streams"
      emptyDescription="There are no Firehose streams to display."
    />
  );
}
