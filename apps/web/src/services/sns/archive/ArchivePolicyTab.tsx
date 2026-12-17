import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { formatDateTime } from '../../../utils/format';
import { snsPaths } from '../sns-paths';
import type { TopicDetail } from '../sns-types';

const COLUMNS = 2;

/** Built without a capture. */
export function ArchivePolicyTab({ topic }: { topic: TopicDetail }) {
  const navigate = useNavigate();
  const { archiveRetentionDays } = topic;

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="How long Amazon SNS stores the messages of this topic so that they can be resent to a subscription."
          actions={<Button onClick={() => navigate(snsPaths.editTopic(topic.arn))}>Edit</Button>}
        >
          Archive policy
        </Header>
      }
    >
      {archiveRetentionDays === null ? (
        <EmptyState
          title="No archive policy"
          description="Amazon SNS does not retain the messages of this topic."
        />
      ) : (
        <KeyValuePairs
          columns={COLUMNS}
          items={[
            {
              label: 'Retention period',
              value: `${archiveRetentionDays} ${archiveRetentionDays === 1 ? 'day' : 'days'}`,
            },
            { label: 'Archive starts at', value: formatDateTime(topic.archiveBeginsAt) },
          ]}
        />
      )}
    </Container>
  );
}
