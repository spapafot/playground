import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';

import { CopyableValue } from '../../../components/CopyableValue';
import { EMPTY_VALUE } from '../../../config';
import { formatEnabled } from '../../../utils/format';
import { formatMessageSize } from '../sns-format';
import type { TopicDetail } from '../sns-types';

const DETAIL_COLUMNS = 4;

export function TopicDetailsContainer({ topic }: { topic: TopicDetail }) {
  const items: KeyValuePairsProps.Item[] = [
    { label: 'Name', value: <CopyableValue label="Name" value={topic.name} /> },
    { label: 'ARN', value: <CopyableValue label="ARN" value={topic.arn} /> },
    { label: 'Display name', value: topic.displayName || EMPTY_VALUE },
    { label: 'Maximum message size', value: formatMessageSize(topic.maximumMessageSize) },
    { label: 'Type', value: topic.type },
    { label: 'Topic owner', value: topic.owner || EMPTY_VALUE },
  ];
  if (topic.type === 'FIFO') {
    items.push({
      label: 'Content-based message deduplication',
      value: formatEnabled(topic.contentBasedDeduplication),
    });
  }

  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs columns={DETAIL_COLUMNS} items={items} />
    </Container>
  );
}
