import { subscriptionApiPath, topicApiPath } from './sns-api';
import type {
  SubscriptionDetail,
  SubscriptionSummary,
  TopicDetail,
  TopicSummary,
} from './sns-types';

const ARN_PREFIX = 'arn:aws:sns:us-east-1:000000000000';

export const DEFAULT_TOPIC_POLICY = JSON.stringify({
  Version: '2008-10-17',
  Id: '__default_policy_ID',
  Statement: [
    {
      Sid: '__default_statement_ID',
      Effect: 'Allow',
      Principal: { AWS: '*' },
      Action: ['SNS:Publish', 'SNS:Subscribe'],
      Resource: `${ARN_PREFIX}:orders`,
    },
  ],
});

export const DEFAULT_EFFECTIVE_DELIVERY_POLICY = JSON.stringify({
  http: {
    defaultHealthyRetryPolicy: {
      minDelayTarget: 20,
      maxDelayTarget: 20,
      numRetries: 3,
      numMaxDelayRetries: 0,
      numNoDelayRetries: 0,
      numMinDelayRetries: 0,
      backoffFunction: 'linear',
    },
    disableSubscriptionOverrides: false,
    defaultRequestPolicy: { headerContentType: 'text/plain; charset=UTF-8' },
  },
});

export function topicArnFor(topicName: string): string {
  return `${ARN_PREFIX}:${topicName}`;
}

export function subscriptionArnFor(topicName: string, id: string): string {
  return `${ARN_PREFIX}:${topicName}:${id}`;
}

/** The fetch path the web app requests for a topic, for mockApi keys. */
export function topicApiUrl(topicArn: string): string {
  return `/api${topicApiPath(topicArn)}`;
}

export function subscriptionApiUrl(subscriptionArn: string): string {
  return `/api${subscriptionApiPath(subscriptionArn)}`;
}

export function createTopicSummary(topicName: string): TopicSummary {
  return {
    name: topicName,
    arn: topicArnFor(topicName),
    type: topicName.endsWith('.fifo') ? 'FIFO' : 'Standard',
  };
}

/** Builds a topic as GET /api/sns/topics/:arn returns it, for tests. */
export function createTopicDetail(changes: Partial<TopicDetail> = {}): TopicDetail {
  const summary = createTopicSummary(changes.name ?? 'orders');
  const isFifo = (changes.type ?? summary.type) === 'FIFO';
  return {
    ...summary,
    displayName: '',
    owner: '000000000000',
    subscriptionsConfirmed: 0,
    subscriptionsPending: 0,
    contentBasedDeduplication: isFifo ? false : null,
    fifoThroughputScope: isFifo ? 'MessageGroup' : null,
    maximumMessageSize: 262144,
    kmsMasterKeyId: null,
    tracingConfig: null,
    policy: DEFAULT_TOPIC_POLICY,
    deliveryPolicy: null,
    effectiveDeliveryPolicy: DEFAULT_EFFECTIVE_DELIVERY_POLICY,
    deliveryLogging: [],
    archiveRetentionDays: null,
    archiveBeginsAt: null,
    tags: {},
    ...changes,
  };
}

/** Builds a confirmed SQS subscription as the list routes return it, for tests. */
export function createSubscriptionSummary(
  changes: Partial<SubscriptionSummary> = {},
): SubscriptionSummary {
  const id = changes.id ?? '5d24d5c4-0250-4ecf-8f92-0f9b06a33ef9';
  const topicArn = changes.topicArn ?? topicArnFor('orders');
  return {
    arn: `${topicArn}:${id}`,
    id,
    topicArn,
    protocol: 'sqs',
    endpoint: 'arn:aws:sqs:us-east-1:000000000000:orders-queue',
    status: 'Confirmed',
    owner: '000000000000',
    ...changes,
  };
}

/** A subscription waiting for confirmation, which SNS lists without an ARN. */
export function createPendingSubscription(
  changes: Partial<SubscriptionSummary> = {},
): SubscriptionSummary {
  return createSubscriptionSummary({
    arn: null,
    id: null,
    protocol: 'email',
    endpoint: 'test@example.com',
    status: 'Pending confirmation',
    ...changes,
  });
}

export function createSubscriptionDetail(
  changes: Partial<SubscriptionDetail> = {},
): SubscriptionDetail {
  return {
    ...createSubscriptionSummary(changes),
    subscriptionPrincipal: 'arn:aws:iam::000000000000:user/emulator',
    filterPolicy: null,
    filterPolicyScope: null,
    rawMessageDelivery: false,
    redrivePolicy: null,
    replayPolicy: null,
    replayStatus: null,
    ...changes,
  };
}
