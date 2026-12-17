import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { JsonBlock } from '../../../components/JsonBlock';
import { TagsTable } from '../../../components/TagsTable';
import { ArchivePolicyTab } from '../archive/ArchivePolicyTab';
import { DeliveryLoggingTab } from '../delivery-logging/DeliveryLoggingTab';
import { IntegrationsTab } from '../integrations/IntegrationsTab';
import { snsPaths } from '../sns-paths';
import type { TopicDetail } from '../sns-types';
import { SubscriptionsTable } from '../subscriptions/SubscriptionsTable';
import { ManageTagsModal } from './ManageTagsModal';
import { describeDeliveryPolicy, prettyPrintJson } from './topic-display';

const ACCESS_POLICY_DESCRIPTION =
  'This policy defines who can access your topic. By default, only the topic owner can ' +
  'publish or subscribe to the topic.';
const DELIVERY_POLICY_DESCRIPTION =
  'The policy defines how Amazon SNS retries failed deliveries to HTTP/S endpoints.';
const DELIVERY_POLICY_COLUMNS = 2;

interface TopicTabProps {
  topic: TopicDetail;
}

function EditButton({ topic }: TopicTabProps) {
  const navigate = useNavigate();
  return <Button onClick={() => navigate(snsPaths.editTopic(topic.arn))}>Edit</Button>;
}

function AccessPolicyTab({ topic }: TopicTabProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Access policy" />}
          description={ACCESS_POLICY_DESCRIPTION}
        >
          Access policy
        </Header>
      }
    >
      {topic.policy ? (
        <JsonBlock label="Access policy" text={prettyPrintJson(topic.policy)} showCopyButton />
      ) : (
        <EmptyState
          title="No access policy"
          description="This topic does not have an access policy."
        />
      )}
    </Container>
  );
}

function DeliveryPolicyTab({ topic }: TopicTabProps) {
  const policyText = topic.effectiveDeliveryPolicy ?? topic.deliveryPolicy;

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Delivery policy (HTTP/S)" />}
          description={DELIVERY_POLICY_DESCRIPTION}
          actions={<EditButton topic={topic} />}
        >
          Delivery policy (HTTP/S)
        </Header>
      }
    >
      <ColumnLayout columns={2} variant="text-grid">
        <KeyValuePairs
          columns={DELIVERY_POLICY_COLUMNS}
          items={describeDeliveryPolicy(policyText)}
        />
        <FormField label="JSON preview" stretch>
          {policyText ? (
            <JsonBlock label="Delivery policy" text={prettyPrintJson(policyText)} showCopyButton />
          ) : (
            <EmptyState
              title="No delivery policy"
              description="This topic does not report a delivery policy."
            />
          )}
        </FormField>
      </ColumnLayout>
    </Container>
  );
}

function EncryptionTab({ topic }: TopicTabProps) {
  const kmsKeyId = topic.kmsMasterKeyId;
  const items = [{ label: 'Encryption', value: kmsKeyId ? 'Enabled' : 'Disabled' }];
  if (kmsKeyId) {
    items.push({ label: 'AWS KMS key', value: kmsKeyId });
  }

  return (
    <Container
      header={
        <Header variant="h2" actions={<EditButton topic={topic} />}>
          Encryption
        </Header>
      }
    >
      <KeyValuePairs columns={2} items={items} />
    </Container>
  );
}

function TagsTab({ topic }: TopicTabProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <TagsTable
        tags={topic.tags}
        emptyDescription="This topic does not have any tags."
        actions={<Button onClick={() => setIsModalOpen(true)}>Manage tags</Button>}
      />
      {isModalOpen && <ManageTagsModal topic={topic} onDismiss={() => setIsModalOpen(false)} />}
    </>
  );
}

export function TopicTabs({ topic }: TopicTabProps) {
  const tabs: TabsProps.Tab[] = [
    {
      id: 'subscriptions',
      label: 'Subscriptions',
      content: <SubscriptionsTable topicArn={topic.arn} />,
    },
    { id: 'access-policy', label: 'Access policy', content: <AccessPolicyTab topic={topic} /> },
  ];
  // FIFO topics only deliver to SQS, so the HTTP/S delivery policy does not apply to them.
  if (topic.type === 'Standard') {
    tabs.push({
      id: 'delivery-policy',
      label: 'Delivery policy (HTTP/S)',
      content: <DeliveryPolicyTab topic={topic} />,
    });
  }
  tabs.push({
    id: 'delivery-status-logging',
    label: 'Delivery status logging',
    content: <DeliveryLoggingTab topic={topic} />,
  });
  if (topic.type === 'FIFO') {
    tabs.push({
      id: 'archive-policy',
      label: 'Archive policy',
      content: <ArchivePolicyTab topic={topic} />,
    });
  }
  tabs.push(
    { id: 'encryption', label: 'Encryption', content: <EncryptionTab topic={topic} /> },
    { id: 'tags', label: 'Tags', content: <TagsTab topic={topic} /> },
    {
      id: 'integrations',
      label: 'Integrations',
      content: <IntegrationsTab topicArn={topic.arn} />,
    },
  );

  return <Tabs ariaLabel="Topic settings" tabs={tabs} />;
}
