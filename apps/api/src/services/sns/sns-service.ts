import type { LambdaClient } from '@aws-sdk/client-lambda';
import {
  ConfirmSubscriptionCommand,
  CreateTopicCommand,
  DeleteTopicCommand,
  GetSubscriptionAttributesCommand,
  GetTopicAttributesCommand,
  ListTagsForResourceCommand,
  type MessageAttributeValue,
  PublishCommand,
  SetSubscriptionAttributesCommand,
  SetTopicAttributesCommand,
  type SNSClient,
  SubscribeCommand,
  type Subscription,
  TagResourceCommand,
  UnsubscribeCommand,
  UntagResourceCommand,
  paginateListSubscriptions,
  paginateListSubscriptionsByTopic,
  paginateListTopics,
} from '@aws-sdk/client-sns';
import type { SQSClient } from '@aws-sdk/client-sqs';
import { grantInvokePermission, lambdaStatementId } from '../shared/lambda-permission.js';
import { addQueuePolicyStatement, queueSendStatement } from '../shared/resource-policy.js';
import { type DeliveryLogging, toDeliveryLogging } from './delivery-logging/delivery-logging.js';

const FIFO_SUFFIX = '.fifo';
const ARN_SEPARATOR = ':';
/** arn:aws:sns:<region>:<account>:<topic name>[:<subscription id>] */
const TOPIC_NAME_ARN_INDEX = 5;
const SUBSCRIPTION_ID_ARN_INDEX = 6;
// ListSubscriptions returns these words in place of an ARN for unconfirmed or removed ones
const PENDING_CONFIRMATION_ARN = 'PendingConfirmation';
const DELETED_ARN = 'Deleted';
export const DEFAULT_MAXIMUM_MESSAGE_SIZE_BYTES = 262144;
const FUNCTION_STATEMENT_ID_PREFIX = 'playground-sns-';

export type TopicType = 'Standard' | 'FIFO';
export type SubscriptionStatus = 'Confirmed' | 'Pending confirmation' | 'Deleted';
export type PublishAttributeType = 'String' | 'String.Array' | 'Number' | 'Binary';

export interface TopicSummary {
  name: string;
  arn: string;
  type: TopicType;
}

export interface TopicDetail extends TopicSummary {
  displayName: string;
  owner: string;
  subscriptionsConfirmed: number;
  subscriptionsPending: number;
  /** Null for Standard topics, where the setting does not exist. */
  contentBasedDeduplication: boolean | null;
  /** "MessageGroup" or "Topic" on FIFO topics, null on Standard topics. */
  fifoThroughputScope: string | null;
  maximumMessageSize: number;
  kmsMasterKeyId: string | null;
  tracingConfig: string | null;
  policy: string | null;
  deliveryPolicy: string | null;
  effectiveDeliveryPolicy: string | null;
  deliveryLogging: DeliveryLogging[];
  /** How long a FIFO topic keeps its messages for replay; null without an archive policy. */
  archiveRetentionDays: number | null;
  /** The earliest message a replay can start from. */
  archiveBeginsAt: string | null;
  tags: Record<string, string>;
}

export interface SubscriptionSummary {
  /** Null while the subscription waits for confirmation: SNS lists it without an ARN. */
  arn: string | null;
  id: string | null;
  topicArn: string;
  protocol: string;
  endpoint: string;
  status: SubscriptionStatus;
  owner: string;
}

export interface SubscriptionDetail extends SubscriptionSummary {
  subscriptionPrincipal: string | null;
  filterPolicy: string | null;
  filterPolicyScope: string | null;
  rawMessageDelivery: boolean;
  redrivePolicy: string | null;
  /** The last replay of a FIFO topic's archived messages, as the raw ReplayPolicy JSON. */
  replayPolicy: string | null;
  replayStatus: string | null;
}

export interface CreateTopicInput {
  name: string;
  attributes?: Record<string, string>;
  tags?: Record<string, string>;
}

export interface PublishAttributeInput {
  name: string;
  type: PublishAttributeType;
  value: string;
}

export interface PublishInput {
  subject?: string;
  message: string;
  messageStructure?: 'json';
  messageGroupId?: string;
  messageDeduplicationId?: string;
  attributes?: PublishAttributeInput[];
}

export interface PublishedMessage {
  messageId: string;
  sequenceNumber: string | null;
}

export interface CreateSubscriptionInput {
  topicArn: string;
  protocol: string;
  endpoint: string;
  attributes?: Record<string, string>;
  /** For an SQS endpoint: add the statement that lets this topic send to the queue. */
  allowQueueAccess?: boolean;
  /** For a Lambda endpoint: add the statement that lets this topic invoke the function. */
  allowFunctionInvoke?: boolean;
}

export interface TagChanges {
  removedKeys: string[];
  /** Tags to add or overwrite; unchanged tags are left out. */
  changedTags: Record<string, string>;
}

/** An error the API error mapper turns into 409 Conflict. */
function conflictError(message: string): Error {
  return Object.assign(new Error(message), {
    name: 'ResourceAlreadyExistsException',
    $metadata: { httpStatusCode: 409 },
  });
}

function toNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return value === undefined || value === '' || !Number.isFinite(parsed) ? fallback : parsed;
}

function emptyToNull(value: string | undefined): string | null {
  return value === undefined || value === '' ? null : value;
}

export function topicNameFromArn(topicArn: string): string {
  return topicArn.split(ARN_SEPARATOR)[TOPIC_NAME_ARN_INDEX] ?? '';
}

export function topicTypeFromName(topicName: string): TopicType {
  return topicName.endsWith(FIFO_SUFFIX) ? 'FIFO' : 'Standard';
}

/** ListTopics returns only ARNs, so the list is built from them without per-topic calls. */
export function toTopicSummary(topicArn: string): TopicSummary {
  const name = topicNameFromArn(topicArn);
  return { name, arn: topicArn, type: topicTypeFromName(name) };
}

/** ArchivePolicy is JSON such as {"MessageRetentionPeriod":"30"}; "{}" turns it off. */
function readArchiveRetention(archivePolicy: string | undefined): number | null {
  if (!archivePolicy) return null;
  try {
    const policy = JSON.parse(archivePolicy) as { MessageRetentionPeriod?: number | string };
    return policy.MessageRetentionPeriod === undefined
      ? null
      : Number(policy.MessageRetentionPeriod);
  } catch {
    return null;
  }
}

export function toTopicDetail(
  topicArn: string,
  attributes: Record<string, string>,
  tags: Record<string, string>,
): TopicDetail {
  const summary = toTopicSummary(topicArn);
  const isFifo = attributes.FifoTopic === 'true' || summary.type === 'FIFO';

  return {
    ...summary,
    type: isFifo ? 'FIFO' : 'Standard',
    displayName: attributes.DisplayName ?? '',
    owner: attributes.Owner ?? '',
    subscriptionsConfirmed: toNumber(attributes.SubscriptionsConfirmed, 0),
    subscriptionsPending: toNumber(attributes.SubscriptionsPending, 0),
    contentBasedDeduplication: isFifo ? attributes.ContentBasedDeduplication === 'true' : null,
    fifoThroughputScope: isFifo ? (emptyToNull(attributes.FifoThroughputScope) ?? 'Topic') : null,
    maximumMessageSize: toNumber(attributes.MaximumMessageSize, DEFAULT_MAXIMUM_MESSAGE_SIZE_BYTES),
    kmsMasterKeyId: emptyToNull(attributes.KmsMasterKeyId),
    tracingConfig: emptyToNull(attributes.TracingConfig),
    policy: emptyToNull(attributes.Policy),
    deliveryPolicy: emptyToNull(attributes.DeliveryPolicy),
    effectiveDeliveryPolicy: emptyToNull(attributes.EffectiveDeliveryPolicy),
    deliveryLogging: toDeliveryLogging(attributes),
    archiveRetentionDays: readArchiveRetention(attributes.ArchivePolicy),
    archiveBeginsAt: emptyToNull(attributes.BeginningArchiveTime),
    tags,
  };
}

function isSubscriptionArn(value: string | undefined): value is string {
  return value?.startsWith('arn:') ?? false;
}

export function subscriptionIdFromArn(subscriptionArn: string): string | null {
  if (!isSubscriptionArn(subscriptionArn)) return null;
  return subscriptionArn.split(ARN_SEPARATOR)[SUBSCRIPTION_ID_ARN_INDEX] ?? null;
}

function statusFromListedArn(listedArn: string | undefined): SubscriptionStatus {
  if (listedArn === PENDING_CONFIRMATION_ARN) return 'Pending confirmation';
  if (listedArn === DELETED_ARN) return 'Deleted';
  return 'Confirmed';
}

export function toSubscriptionSummary(subscription: Subscription): SubscriptionSummary {
  const listedArn = subscription.SubscriptionArn;
  const arn = isSubscriptionArn(listedArn) ? listedArn : null;

  return {
    arn,
    id: arn ? subscriptionIdFromArn(arn) : null,
    topicArn: subscription.TopicArn ?? '',
    protocol: subscription.Protocol ?? '',
    endpoint: subscription.Endpoint ?? '',
    status: statusFromListedArn(listedArn),
    owner: subscription.Owner ?? '',
  };
}

export function toSubscriptionDetail(
  subscriptionArn: string,
  attributes: Record<string, string>,
): SubscriptionDetail {
  const filterPolicy = emptyToNull(attributes.FilterPolicy);

  return {
    arn: subscriptionArn,
    id: subscriptionIdFromArn(subscriptionArn),
    topicArn: attributes.TopicArn ?? '',
    protocol: attributes.Protocol ?? '',
    endpoint: attributes.Endpoint ?? '',
    status: attributes.PendingConfirmation === 'true' ? 'Pending confirmation' : 'Confirmed',
    owner: attributes.Owner ?? '',
    subscriptionPrincipal: emptyToNull(attributes.SubscriptionPrincipal),
    filterPolicy,
    // The scope only applies while there is a filter policy to scope
    filterPolicyScope: filterPolicy
      ? (emptyToNull(attributes.FilterPolicyScope) ?? 'MessageAttributes')
      : null,
    rawMessageDelivery: attributes.RawMessageDelivery === 'true',
    redrivePolicy: emptyToNull(attributes.RedrivePolicy),
    replayPolicy: emptyToNull(attributes.ReplayPolicy),
    replayStatus: emptyToNull(attributes.ReplayStatus),
  };
}

export function toMessageAttributes(
  attributes: PublishAttributeInput[],
): Record<string, MessageAttributeValue> {
  return Object.fromEntries(
    attributes.map((attribute) => [
      attribute.name,
      attribute.type === 'Binary'
        ? { DataType: 'Binary', BinaryValue: Buffer.from(attribute.value, 'base64') }
        : { DataType: attribute.type, StringValue: attribute.value },
    ]),
  );
}

export function diffTags(
  current: Record<string, string>,
  desired: Record<string, string>,
): TagChanges {
  return {
    removedKeys: Object.keys(current).filter((key) => !(key in desired)),
    changedTags: Object.fromEntries(
      Object.entries(desired).filter(([key, value]) => current[key] !== value),
    ),
  };
}

function toTagList(tags: Record<string, string>) {
  return Object.entries(tags).map(([Key, Value]) => ({ Key, Value }));
}

const SNS_SERVICE_PRINCIPAL = 'sns.amazonaws.com';

/** The Sid the console gives the statement it adds when a queue subscribes to a topic. */
export function topicSubscriptionStatementId(topicArn: string): string {
  return `topic-subscription-${topicArn}`;
}

/** The Sid of the statement that lets a topic invoke a function, one per topic. */
export function functionInvokeStatementId(topicArn: string): string {
  return lambdaStatementId(`${FUNCTION_STATEMENT_ID_PREFIX}${topicNameFromArn(topicArn)}`);
}

export function createSnsService(
  getClient: () => SNSClient,
  getSqsClient: () => SQSClient,
  getLambdaClient: () => LambdaClient,
) {
  async function listTopicArns(): Promise<string[]> {
    const topicArns: string[] = [];
    for await (const page of paginateListTopics({ client: getClient() }, {})) {
      for (const topic of page.Topics ?? []) {
        if (topic.TopicArn) topicArns.push(topic.TopicArn);
      }
    }
    return topicArns;
  }

  async function getTopicAttributes(topicArn: string): Promise<Record<string, string>> {
    const response = await getClient().send(new GetTopicAttributesCommand({ TopicArn: topicArn }));
    return response.Attributes ?? {};
  }

  async function getTags(resourceArn: string): Promise<Record<string, string>> {
    const response = await getClient().send(
      new ListTagsForResourceCommand({ ResourceArn: resourceArn }),
    );
    return Object.fromEntries((response.Tags ?? []).map((tag) => [tag.Key, tag.Value ?? '']));
  }

  async function countTopics(): Promise<number> {
    return (await listTopicArns()).length;
  }

  async function listTopics(): Promise<TopicSummary[]> {
    return (await listTopicArns()).map(toTopicSummary);
  }

  async function getTopic(topicArn: string): Promise<TopicDetail> {
    const [attributes, tags] = await Promise.all([getTopicAttributes(topicArn), getTags(topicArn)]);
    return toTopicDetail(topicArn, attributes, tags);
  }

  async function createTopic(input: CreateTopicInput): Promise<string> {
    // CreateTopic returns the existing ARN for a name in use, which would silently drop the
    // new settings, so an existing name is reported as a conflict instead
    const existingArn = (await listTopicArns()).find(
      (topicArn) => topicNameFromArn(topicArn) === input.name,
    );
    if (existingArn) throw conflictError(`A topic named ${input.name} already exists.`);

    const response = await getClient().send(
      new CreateTopicCommand({
        Name: input.name,
        Attributes: input.attributes,
        Tags: input.tags && Object.keys(input.tags).length > 0 ? toTagList(input.tags) : undefined,
      }),
    );
    return response.TopicArn ?? '';
  }

  /** SetTopicAttributes takes one attribute per call, so they are applied one at a time. */
  async function updateTopicAttributes(
    topicArn: string,
    attributes: Record<string, string>,
  ): Promise<void> {
    for (const [name, value] of Object.entries(attributes)) {
      await getClient().send(
        new SetTopicAttributesCommand({
          TopicArn: topicArn,
          AttributeName: name,
          AttributeValue: value,
        }),
      );
    }
  }

  /** Replaces the topic's tags with the given set. */
  async function setTopicTags(topicArn: string, tags: Record<string, string>): Promise<void> {
    const { removedKeys, changedTags } = diffTags(await getTags(topicArn), tags);

    if (removedKeys.length > 0) {
      await getClient().send(
        new UntagResourceCommand({ ResourceArn: topicArn, TagKeys: removedKeys }),
      );
    }
    if (Object.keys(changedTags).length > 0) {
      await getClient().send(
        new TagResourceCommand({ ResourceArn: topicArn, Tags: toTagList(changedTags) }),
      );
    }
  }

  async function deleteTopic(topicArn: string): Promise<void> {
    // DeleteTopic succeeds for a topic that does not exist; this lookup turns that into a 404
    await getTopicAttributes(topicArn);
    await getClient().send(new DeleteTopicCommand({ TopicArn: topicArn }));
  }

  async function listTopicSubscriptions(topicArn: string): Promise<SubscriptionSummary[]> {
    const subscriptions: SubscriptionSummary[] = [];
    const pages = paginateListSubscriptionsByTopic({ client: getClient() }, { TopicArn: topicArn });
    for await (const page of pages) {
      subscriptions.push(...(page.Subscriptions ?? []).map(toSubscriptionSummary));
    }
    return subscriptions;
  }

  async function publish(topicArn: string, input: PublishInput): Promise<PublishedMessage> {
    const hasAttributes = input.attributes !== undefined && input.attributes.length > 0;
    const response = await getClient().send(
      new PublishCommand({
        TopicArn: topicArn,
        Subject: input.subject || undefined,
        Message: input.message,
        MessageStructure: input.messageStructure,
        MessageGroupId: input.messageGroupId || undefined,
        MessageDeduplicationId: input.messageDeduplicationId || undefined,
        MessageAttributes: hasAttributes ? toMessageAttributes(input.attributes ?? []) : undefined,
      }),
    );
    return { messageId: response.MessageId ?? '', sequenceNumber: response.SequenceNumber ?? null };
  }

  async function listSubscriptions(): Promise<SubscriptionSummary[]> {
    const subscriptions: SubscriptionSummary[] = [];
    for await (const page of paginateListSubscriptions({ client: getClient() }, {})) {
      subscriptions.push(...(page.Subscriptions ?? []).map(toSubscriptionSummary));
    }
    return subscriptions;
  }

  async function createSubscription(input: CreateSubscriptionInput): Promise<string> {
    // The emulator, like AWS, drops messages for a queue or function whose policy does not let
    // the topic deliver, so the statement goes in before the subscription starts delivering
    if (input.protocol === 'lambda' && input.allowFunctionInvoke) {
      await grantInvokePermission(getLambdaClient(), {
        functionArn: input.endpoint,
        principal: SNS_SERVICE_PRINCIPAL,
        sourceArn: input.topicArn,
        statementId: functionInvokeStatementId(input.topicArn),
      });
    }
    if (input.protocol === 'sqs' && input.allowQueueAccess) {
      await addQueuePolicyStatement(
        getSqsClient(),
        input.endpoint,
        queueSendStatement(
          topicSubscriptionStatementId(input.topicArn),
          SNS_SERVICE_PRINCIPAL,
          input.endpoint,
          input.topicArn,
        ),
      );
    }
    const response = await getClient().send(
      new SubscribeCommand({
        TopicArn: input.topicArn,
        Protocol: input.protocol,
        Endpoint: input.endpoint,
        Attributes: input.attributes,
        // Without this a subscription waiting for confirmation comes back without an ARN
        ReturnSubscriptionArn: true,
      }),
    );
    return response.SubscriptionArn ?? '';
  }

  /** The token is in the confirmation message that SNS sent to the endpoint. */
  async function confirmSubscription(topicArn: string, token: string): Promise<string> {
    const response = await getClient().send(
      new ConfirmSubscriptionCommand({ TopicArn: topicArn, Token: token }),
    );
    return response.SubscriptionArn ?? '';
  }

  async function getSubscription(subscriptionArn: string): Promise<SubscriptionDetail> {
    const response = await getClient().send(
      new GetSubscriptionAttributesCommand({ SubscriptionArn: subscriptionArn }),
    );
    return toSubscriptionDetail(subscriptionArn, response.Attributes ?? {});
  }

  /** SetSubscriptionAttributes takes one attribute per call, so they are applied in turn. */
  async function updateSubscriptionAttributes(
    subscriptionArn: string,
    attributes: Record<string, string>,
  ): Promise<void> {
    for (const [name, value] of Object.entries(attributes)) {
      await getClient().send(
        new SetSubscriptionAttributesCommand({
          SubscriptionArn: subscriptionArn,
          AttributeName: name,
          AttributeValue: value,
        }),
      );
    }
  }

  async function deleteSubscription(subscriptionArn: string): Promise<void> {
    // Unsubscribe succeeds for an unknown ARN; this lookup turns that into a 404
    await getClient().send(
      new GetSubscriptionAttributesCommand({ SubscriptionArn: subscriptionArn }),
    );
    await getClient().send(new UnsubscribeCommand({ SubscriptionArn: subscriptionArn }));
  }

  return {
    countTopics,
    listTopics,
    getTopic,
    createTopic,
    updateTopicAttributes,
    setTopicTags,
    deleteTopic,
    listTopicSubscriptions,
    publish,
    listSubscriptions,
    createSubscription,
    confirmSubscription,
    getSubscription,
    updateSubscriptionAttributes,
    deleteSubscription,
  };
}

export type SnsService = ReturnType<typeof createSnsService>;
