import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import type { QueueDetail } from '../../api/types';
import { CopyableValue } from '../../components/CopyableValue';
import { InfoLink } from '../../components/InfoLink';
import { EMPTY_VALUE } from '../../config';
import { formatDurationWithUnit } from '../../utils/duration';
import {
  formatEnabled,
  formatIsoMinute,
  formatKibibytes,
  formatNumericAttribute,
} from '../../utils/format';
import {
  formatDeduplicationScope,
  formatFifoThroughputLimit,
  formatHighThroughputFifo,
  formatRedriveAllowPolicy,
} from './queue-attributes';

const DETAIL_COLUMNS = 3;

function formatSeconds(value: string | undefined): string {
  return formatNumericAttribute(value, formatDurationWithUnit);
}

export function QueueDetailsContainer({ queue }: { queue: QueueDetail }) {
  const { attributes } = queue;

  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Queue details" />}>
          Details
        </Header>
      }
      footer={
        <ExpandableSection headerText="More" variant="footer">
          <KeyValuePairs
            columns={DETAIL_COLUMNS}
            items={[
              { label: 'Created', value: formatIsoMinute(queue.createdTimestamp) },
              {
                label: 'Maximum message size',
                value: formatNumericAttribute(attributes.MaximumMessageSize, formatKibibytes),
              },
              { label: 'Last updated', value: formatIsoMinute(queue.lastModifiedTimestamp) },
              {
                label: 'Message retention period',
                value: formatSeconds(attributes.MessageRetentionPeriod),
              },
              {
                label: 'Default visibility timeout',
                value: formatSeconds(attributes.VisibilityTimeout),
              },
              { label: 'Messages available', value: queue.messagesAvailable },
              { label: 'Delivery delay', value: formatSeconds(attributes.DelaySeconds) },
              {
                label: 'Messages in flight (not available to other consumers)',
                value: queue.messagesInFlight,
              },
              {
                label: 'Receive message wait time',
                value: formatSeconds(attributes.ReceiveMessageWaitTimeSeconds),
              },
              { label: 'Messages delayed', value: queue.messagesDelayed },
              {
                label: 'Content-based deduplication',
                value: formatEnabled(queue.contentBasedDeduplication),
              },
              { label: 'High throughput FIFO', value: formatHighThroughputFifo(queue) },
              {
                label: 'Deduplication scope',
                value: formatDeduplicationScope(attributes.DeduplicationScope),
              },
              {
                label: 'FIFO throughput limit',
                value: formatFifoThroughputLimit(attributes.FifoThroughputLimit),
              },
              {
                label: 'Redrive allow policy',
                value: formatRedriveAllowPolicy(attributes.RedriveAllowPolicy),
              },
            ]}
          />
        </ExpandableSection>
      }
    >
      <KeyValuePairs
        columns={DETAIL_COLUMNS}
        items={[
          { label: 'Name', value: <CopyableValue label="Name" value={queue.name} /> },
          { label: 'Type', value: queue.type },
          { label: 'ARN', value: <CopyableValue label="ARN" value={queue.arn} /> },
          { label: 'Encryption', value: queue.encryption },
          { label: 'URL', value: <CopyableValue label="URL" value={queue.url} /> },
          {
            label: 'Dead-letter queue',
            value: attributes.RedrivePolicy ? 'Enabled' : EMPTY_VALUE,
          },
        ]}
      />
    </Container>
  );
}
