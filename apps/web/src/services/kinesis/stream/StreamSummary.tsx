import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import ColumnLayout from '@cloudscape-design/components/column-layout';

import { CopyableValue } from '../../../components/CopyableValue';
import {
  CAPACITY_MODE_LABELS,
  formatRecordSize,
  formatRetention,
  formatStreamDate,
} from '../kinesis-format';
import type { DataStreamDetails } from '../kinesis-types';
import { StreamStatus } from '../StreamStatus';

export function StreamSummary({ stream }: { stream: DataStreamDetails }) {
  const columns: KeyValuePairsProps.Item[][] = [
    [
      { label: 'Status', value: <StreamStatus status={stream.status} /> },
      { label: 'Capacity mode', value: CAPACITY_MODE_LABELS[stream.capacityMode] },
    ],
    [
      { label: 'Data retention period', value: formatRetention(stream.retentionHours) },
      { label: 'Maximum record size', value: formatRecordSize(stream.maxRecordSizeKib) },
    ],
    [{ label: 'ARN', value: <CopyableValue label="ARN" value={stream.arn} /> }],
    [{ label: 'Creation time', value: formatStreamDate(stream.createdAt) }],
  ];
  return (
    <Container header={<Header variant="h2">Data stream summary</Header>}>
      <ColumnLayout columns={columns.length} variant="text-grid">
        {columns.map((items, index) => (
          <KeyValuePairs key={index} items={items} />
        ))}
      </ColumnLayout>
    </Container>
  );
}
