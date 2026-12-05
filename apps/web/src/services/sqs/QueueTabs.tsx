import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Tabs from '@cloudscape-design/components/tabs';

import type { QueueDetail } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { JsonBlock } from '../../components/JsonBlock';
import { TagsTable } from '../../components/TagsTable';
import { EMPTY_VALUE } from '../../config';
import { parseRedrivePolicy, prettyPrintJson } from './queue-attributes';

function QueuePoliciesTab({ queue }: { queue: QueueDetail }) {
  const policy = queue.attributes.Policy;

  return (
    <Container header={<Header variant="h2">Access policy</Header>}>
      {policy ? (
        <JsonBlock label="Access policy" text={prettyPrintJson(policy)} showCopyButton />
      ) : (
        <EmptyState
          title="No access policy"
          description="This queue does not have an access policy."
        />
      )}
    </Container>
  );
}

function DeadLetterQueueTab({ queue }: { queue: QueueDetail }) {
  const redrivePolicy = parseRedrivePolicy(queue.attributes.RedrivePolicy);

  return (
    <Container header={<Header variant="h2">Dead-letter queue</Header>}>
      {redrivePolicy ? (
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Queue ARN', value: redrivePolicy.deadLetterTargetArn ?? EMPTY_VALUE },
            { label: 'Maximum receives', value: redrivePolicy.maxReceiveCount ?? EMPTY_VALUE },
          ]}
        />
      ) : (
        <EmptyState
          title="Disabled"
          description="This queue does not send undeliverable messages to a dead-letter queue."
        />
      )}
    </Container>
  );
}

function TaggingTab({ queue }: { queue: QueueDetail }) {
  return <TagsTable tags={queue.tags} emptyDescription="This queue does not have any tags." />;
}

function EncryptionTab({ queue }: { queue: QueueDetail }) {
  const { KmsMasterKeyId: kmsKeyId, KmsDataKeyReusePeriodSeconds: dataKeyReusePeriod } =
    queue.attributes;

  return (
    <Container header={<Header variant="h2">Encryption</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Server-side encryption', value: queue.encryption },
          { label: 'KMS key', value: kmsKeyId ?? EMPTY_VALUE },
          {
            label: 'Data key reuse period',
            value: dataKeyReusePeriod ? `${dataKeyReusePeriod} seconds` : EMPTY_VALUE,
          },
        ]}
      />
    </Container>
  );
}

export function QueueTabs({ queue }: { queue: QueueDetail }) {
  return (
    <Tabs
      ariaLabel="Queue settings"
      tabs={[
        {
          id: 'queue-policies',
          label: 'Queue policies',
          content: <QueuePoliciesTab queue={queue} />,
        },
        {
          id: 'dead-letter-queue',
          label: 'Dead-letter queue',
          content: <DeadLetterQueueTab queue={queue} />,
        },
        { id: 'tagging', label: 'Tagging', content: <TaggingTab queue={queue} /> },
        { id: 'encryption', label: 'Encryption', content: <EncryptionTab queue={queue} /> },
      ]}
    />
  );
}
