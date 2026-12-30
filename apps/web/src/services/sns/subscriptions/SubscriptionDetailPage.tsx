import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { ArnLink } from '../../../components/ArnLink';
import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime, formatEnabled } from '../../../utils/format';
import { replayRangeOf } from '../archive/archive-policy';
import { ReplayButton } from '../archive/ReplayButton';
import {
  formatProtocol,
  SUBSCRIPTION_STATUS_TYPES,
  subscriptionIdFromArn,
  topicNameFromArn,
  topicTypeFromArn,
} from '../sns-format';
import { snsPaths } from '../sns-paths';
import { useSubscription } from '../sns-queries';
import type { SubscriptionDetail } from '../sns-types';
import {
  deadLetterQueueArnOf,
  prettyPrintJson,
  supportsRawMessageDelivery,
} from '../subscription-form/subscription-form-model';
import { DeleteSubscriptionsModal } from './DeleteSubscriptionsModal';

const DETAIL_COLUMNS = 3;
const FILTER_POLICY_SCOPE_LABELS: Record<string, string> = {
  MessageAttributes: 'Message attributes',
  MessageBody: 'Message body',
};

function Endpoint({ subscription: { protocol, endpoint } }: { subscription: SubscriptionDetail }) {
  if (!endpoint) return EMPTY_VALUE;
  // The endpoint of a mobile app has an SNS ARN too, but it is no topic
  return protocol === 'application' ? endpoint : <ArnLink arn={endpoint} />;
}

function SubscriptionDetailsContainer({ subscription }: { subscription: SubscriptionDetail }) {
  const arn = subscription.arn ?? '';
  const items: KeyValuePairsProps.Item[] = [
    { label: 'ARN', value: <CopyableValue label="ARN" value={arn} /> },
    { label: 'Endpoint', value: <Endpoint subscription={subscription} /> },
    {
      label: 'Topic',
      value: (
        <RouterLink href={snsPaths.topic(subscription.topicArn)}>
          {topicNameFromArn(subscription.topicArn)}
        </RouterLink>
      ),
    },
    { label: 'Subscription Principal', value: subscription.subscriptionPrincipal ?? EMPTY_VALUE },
    {
      label: 'Status',
      value: (
        <StatusIndicator type={SUBSCRIPTION_STATUS_TYPES[subscription.status]}>
          {subscription.status}
        </StatusIndicator>
      ),
    },
    { label: 'Protocol', value: formatProtocol(subscription.protocol) },
  ];
  if (supportsRawMessageDelivery(subscription.protocol)) {
    items.push({
      label: 'Raw message delivery',
      value: formatEnabled(subscription.rawMessageDelivery),
    });
  }

  const replayRange = replayRangeOf(subscription);
  if (replayRange) {
    const end = replayRange.endingPoint ? formatDateTime(replayRange.endingPoint) : 'no end';
    items.push(
      { label: 'Replay status', value: subscription.replayStatus ?? EMPTY_VALUE },
      { label: 'Replay', value: `${formatDateTime(replayRange.startingPoint)} to ${end}` },
    );
  }

  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs columns={DETAIL_COLUMNS} items={items} />
    </Container>
  );
}

function EditButton({ subscriptionArn }: { subscriptionArn: string }) {
  const navigate = useNavigate();
  return <Button onClick={() => navigate(snsPaths.editSubscription(subscriptionArn))}>Edit</Button>;
}

function FilterPolicyTab({ subscription }: { subscription: SubscriptionDetail }) {
  const { filterPolicy, filterPolicyScope } = subscription;

  return (
    <Container
      header={
        <Header variant="h2" actions={<EditButton subscriptionArn={subscription.arn ?? ''} />}>
          Subscription filter policy
        </Header>
      }
    >
      {filterPolicy ? (
        <SpaceBetween size="l">
          <KeyValuePairs
            columns={DETAIL_COLUMNS}
            items={[
              {
                label: 'Filter policy scope',
                value: FILTER_POLICY_SCOPE_LABELS[filterPolicyScope ?? ''] ?? EMPTY_VALUE,
              },
            ]}
          />
          <JsonBlock
            label="Subscription filter policy JSON"
            text={prettyPrintJson(filterPolicy)}
            showCopyButton
          />
        </SpaceBetween>
      ) : (
        <EmptyState
          title="No subscription filter policy"
          description="This subscription receives every message published to the topic."
        />
      )}
    </Container>
  );
}

function RedrivePolicyTab({ subscription }: { subscription: SubscriptionDetail }) {
  const deadLetterQueueArn = deadLetterQueueArnOf(subscription.redrivePolicy);

  return (
    <Container
      header={
        <Header variant="h2" actions={<EditButton subscriptionArn={subscription.arn ?? ''} />}>
          Redrive policy (dead-letter queue)
        </Header>
      }
    >
      {deadLetterQueueArn ? (
        <KeyValuePairs
          columns={DETAIL_COLUMNS}
          items={[{ label: 'Dead-letter queue', value: deadLetterQueueArn }]}
        />
      ) : (
        <EmptyState
          title="No redrive policy"
          description="Undeliverable messages are not sent to a dead-letter queue."
        />
      )}
    </Container>
  );
}

export function SubscriptionDetailPage() {
  const { arn: subscriptionArn = '' } = useParams();
  const navigate = useNavigate();
  const { data: subscription, error, isPending, refetch } = useSubscription(subscriptionArn);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const subscriptionId = subscriptionIdFromArn(subscriptionArn);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Subscription not found"
        message={`The subscription ${subscriptionArn} does not exist.`}
        backHref={snsPaths.subscriptions}
        backText="Back to Subscriptions"
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              {subscription && topicTypeFromArn(subscription.topicArn) === 'FIFO' && (
                <ReplayButton subscription={subscription} />
              )}
              <EditButton subscriptionArn={subscriptionArn} />
              <Button onClick={() => setIsDeleteModalOpen(true)}>Delete</Button>
            </SpaceBetween>
          }
        >
          {subscriptionId}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="subscription"
            onRetry={() => void refetch()}
          />
        )}
        {isPending && <LoadingState text="Loading subscription" />}
        {subscription && <SubscriptionDetailsContainer subscription={subscription} />}
        {subscription && (
          <Tabs
            ariaLabel="Subscription settings"
            tabs={[
              {
                id: 'filter-policy',
                label: 'Subscription filter policy',
                content: <FilterPolicyTab subscription={subscription} />,
              },
              {
                id: 'redrive-policy',
                label: 'Redrive policy (dead-letter queue)',
                content: <RedrivePolicyTab subscription={subscription} />,
              },
            ]}
          />
        )}
      </SpaceBetween>
      {isDeleteModalOpen && (
        <DeleteSubscriptionsModal
          subscriptionArns={[subscriptionArn]}
          onDeleted={(deletedArns) => {
            if (deletedArns.length > 0) {
              navigate(snsPaths.subscriptions);
            }
          }}
          onDismiss={() => setIsDeleteModalOpen(false)}
        />
      )}
    </ContentLayout>
  );
}
