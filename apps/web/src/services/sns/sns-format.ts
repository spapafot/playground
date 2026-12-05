import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import type { SubscriptionStatus, SubscriptionSummary, TopicType } from './sns-types';

const ARN_SEPARATOR = ':';
/** arn:aws:sns:<region>:<account>:<topic name>[:<subscription id>] */
const TOPIC_NAME_ARN_INDEX = 5;
const SUBSCRIPTION_ID_ARN_INDEX = 6;
const BYTES_PER_KIBIBYTE = 1024;
const FIFO_SUFFIX = '.fifo';

export function topicNameFromArn(topicArn: string): string {
  return topicArn.split(ARN_SEPARATOR)[TOPIC_NAME_ARN_INDEX] ?? '';
}

export function subscriptionIdFromArn(subscriptionArn: string): string {
  return subscriptionArn.split(ARN_SEPARATOR)[SUBSCRIPTION_ID_ARN_INDEX] ?? subscriptionArn;
}

export function topicTypeFromArn(topicArn: string): TopicType {
  return topicNameFromArn(topicArn).endsWith(FIFO_SUFFIX) ? 'FIFO' : 'Standard';
}

/** "256 KiB", as on the topic details page. */
export function formatMessageSize(bytes: number): string {
  return `${bytes / BYTES_PER_KIBIBYTE} KiB`;
}

/** The console shows protocols in upper case, for example "EMAIL" or "SQS". */
export function formatProtocol(protocol: string): string {
  return protocol.toUpperCase();
}

export const SUBSCRIPTION_STATUS_TYPES: Record<SubscriptionStatus, StatusIndicatorProps.Type> = {
  Confirmed: 'success',
  'Pending confirmation': 'pending',
  Deleted: 'stopped',
};

/**
 * Subscriptions waiting for confirmation have no ARN and can share topic, protocol and
 * endpoint only in theory, so this key is unique in practice and stable across refetches.
 */
export function subscriptionKey(subscription: SubscriptionSummary): string {
  return (
    subscription.arn ??
    [subscription.topicArn, subscription.protocol, subscription.endpoint].join(' ')
  );
}
