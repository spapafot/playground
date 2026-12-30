import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { DeleteStreamModal } from '../DeleteStreamModal';
import {
  CAPACITY_MODE_LABELS,
  formatRecordSize,
  formatRetention,
  formatStatus,
  RECORD_DISTRIBUTION_LABELS,
} from '../kinesis-format';
import { kinesisPaths } from '../kinesis-paths';
import { useDataStreams } from '../kinesis-queries';
import type { DataStreamListItem } from '../kinesis-types';
import { StreamStatus } from '../StreamStatus';
import { StreamActionsMenu } from './StreamActionsMenu';

const TITLE = 'Data streams';

const COLUMNS: TableProps.ColumnDefinition<DataStreamListItem>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (stream) => (
      <RouterLink href={kinesisPaths.stream(stream.name)}>{stream.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
    width: 240,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (stream) => <StreamStatus status={stream.status} />,
    sortingField: 'status',
    width: 120,
  },
  {
    id: 'capacityMode',
    header: 'Capacity mode',
    cell: (stream) => CAPACITY_MODE_LABELS[stream.capacityMode],
    sortingField: 'capacityMode',
    width: 130,
  },
  {
    id: 'maxRecordSize',
    header: 'Maximum record size',
    cell: (stream) => formatRecordSize(stream.maxRecordSizeKib),
    sortingField: 'maxRecordSizeKib',
    width: 140,
  },
  {
    id: 'recordDistribution',
    header: 'Record distribution strategy',
    cell: (stream) =>
      stream.recordDistribution
        ? RECORD_DISTRIBUTION_LABELS[stream.recordDistribution]
        : EMPTY_VALUE,
    sortingField: 'recordDistribution',
    width: 160,
  },
  {
    id: 'provisionedShards',
    header: 'Provisioned shards',
    cell: (stream) => provisionedShards(stream) ?? EMPTY_VALUE,
    sortingComparator: (first, second) =>
      (provisionedShards(first) ?? 0) - (provisionedShards(second) ?? 0),
    width: 145,
  },
  {
    id: 'sharingPolicy',
    header: 'Sharing policy',
    cell: (stream) => (stream.hasSharingPolicy ? 'Yes' : 'No'),
    sortingField: 'hasSharingPolicy',
    width: 110,
  },
  {
    id: 'retention',
    header: 'Data retention period',
    cell: (stream) => formatRetention(stream.retentionHours),
    sortingField: 'retentionHours',
    width: 130,
  },
  {
    id: 'encryption',
    header: 'Encryption',
    cell: (stream) => (stream.encryptionKeyId ? 'Enabled' : 'Disabled'),
    sortingComparator: (first, second) =>
      Number(Boolean(first.encryptionKeyId)) - Number(Boolean(second.encryptionKeyId)),
    width: 120,
  },
  {
    id: 'consumers',
    header: 'Consumers with enhanced fan-out',
    cell: (stream) => stream.consumerCount,
    sortingField: 'consumerCount',
    width: 160,
  },
];

/** The shards of an on-demand stream are not the user's to set, so the column leaves them out. */
function provisionedShards(stream: DataStreamListItem): number | undefined {
  return stream.capacityMode === 'PROVISIONED' ? stream.openShardCount : undefined;
}

export function DataStreamsPage() {
  const followLink = useFollowLink();
  const query = useDataStreams();
  const [streamToDelete, setStreamToDelete] = useState<DataStreamListItem>();

  return (
    <>
      <ResourceTable
        title={TITLE}
        info={<InfoLink topic={TITLE} />}
        description="A data stream is an ordered sequence of data records meant to be written to and read from in real time. Data records are distributed into shards."
        query={query}
        columnDefinitions={COLUMNS}
        getKey={(stream) => stream.name}
        getName={(stream) => stream.name}
        getSearchTexts={(stream) => [
          stream.name,
          formatStatus(stream.status),
          CAPACITY_MODE_LABELS[stream.capacityMode],
        ]}
        isSelectable
        emptyTitle="No data streams"
        emptyDescription="There are no data streams to display."
        emptyAction={
          <Button href={kinesisPaths.createDataStream} onFollow={followLink}>
            Create data stream
          </Button>
        }
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <StreamActionsMenu stream={selected} onDelete={setStreamToDelete} />
            <Button variant="primary" href={kinesisPaths.createDataStream} onFollow={followLink}>
              Create data stream
            </Button>
          </SpaceBetween>
        )}
      />
      {streamToDelete && (
        <DeleteStreamModal stream={streamToDelete} onDismiss={() => setStreamToDelete(undefined)} />
      )}
    </>
  );
}
