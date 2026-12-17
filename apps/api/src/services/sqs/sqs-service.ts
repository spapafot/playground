import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import {
  CreateQueueCommand,
  DeleteMessageCommand,
  DeleteQueueCommand,
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
  ListQueueTagsCommand,
  type MessageAttributeValue,
  PurgeQueueCommand,
  type QueueAttributeName,
  ReceiveMessageCommand,
  SendMessageCommand,
  SetQueueAttributesCommand,
  type SQSClient,
  TagQueueCommand,
  UntagQueueCommand,
  paginateListQueues,
} from '@aws-sdk/client-sqs';
import type { MetricSeries, MetricWindow } from '../shared/metric-data.js';
import {
  cancelMessageMoveTask,
  listDeadLetterSourceUrls,
  listMessageMoveTasks,
  type MessageMoveTask,
  startMessageMoveTask,
  type StartMessageMoveTaskInput,
} from './message-move-tasks.js';
import { getQueueMetrics } from './queue-metrics.js';

const FIFO_SUFFIX = '.fifo';
const MILLISECONDS_PER_SECOND = 1000;

export interface QueueSummary {
  name: string;
  url: string;
  arn: string;
  type: 'Standard' | 'FIFO';
  createdTimestamp: string | null;
  lastModifiedTimestamp: string | null;
  messagesAvailable: number;
  messagesInFlight: number;
  messagesDelayed: number;
  encryption: string;
  contentBasedDeduplication: boolean | null;
}

export interface QueueDetail extends QueueSummary {
  attributes: Record<string, string>;
  tags: Record<string, string>;
}

export interface CreateQueueInput {
  name: string;
  attributes?: Record<string, string>;
  tags?: Record<string, string>;
}

export interface SendMessageInput {
  body: string;
  delaySeconds?: number;
  messageGroupId?: string;
  messageDeduplicationId?: string;
  attributes?: Record<string, { dataType: string; stringValue: string }>;
}

export interface ReceiveMessagesInput {
  maxMessages: number;
  waitTimeSeconds: number;
  visibilityTimeout?: number;
}

export interface ReceivedMessage {
  messageId: string;
  receiptHandle: string;
  body: string;
  md5OfBody: string | null;
  sentTimestamp: string | null;
  receiveCount: number;
  attributes: Record<string, string>;
  messageAttributes: Record<string, { dataType: string; stringValue: string | null }>;
}

function epochSecondsToIso(value: string | undefined): string | null {
  if (!value) return null;
  return new Date(Number(value) * MILLISECONDS_PER_SECOND).toISOString();
}

function epochMillisecondsToIso(value: string | undefined): string | null {
  if (!value) return null;
  return new Date(Number(value)).toISOString();
}

function describeEncryption(attributes: Record<string, string>): string {
  if (attributes.KmsMasterKeyId) return 'AWS KMS key (SSE-KMS)';
  if (attributes.SqsManagedSseEnabled === 'true') return 'Amazon SQS key (SSE-SQS)';
  return 'Disabled';
}

export function queueNameFromUrl(queueUrl: string): string {
  return queueUrl.slice(queueUrl.lastIndexOf('/') + 1);
}

export function toQueueSummary(queueUrl: string, attributes: Record<string, string>): QueueSummary {
  const name = queueNameFromUrl(queueUrl);
  const isFifo = attributes.FifoQueue === 'true' || name.endsWith(FIFO_SUFFIX);

  return {
    name,
    url: queueUrl,
    arn: attributes.QueueArn ?? '',
    type: isFifo ? 'FIFO' : 'Standard',
    createdTimestamp: epochSecondsToIso(attributes.CreatedTimestamp),
    lastModifiedTimestamp: epochSecondsToIso(attributes.LastModifiedTimestamp),
    messagesAvailable: Number(attributes.ApproximateNumberOfMessages ?? 0),
    messagesInFlight: Number(attributes.ApproximateNumberOfMessagesNotVisible ?? 0),
    messagesDelayed: Number(attributes.ApproximateNumberOfMessagesDelayed ?? 0),
    encryption: describeEncryption(attributes),
    contentBasedDeduplication: isFifo ? attributes.ContentBasedDeduplication === 'true' : null,
  };
}

export function createSqsService(
  getClient: () => SQSClient,
  getCloudWatchClient: () => CloudWatchClient,
) {
  async function getAttributes(queueUrl: string): Promise<Record<string, string>> {
    const response = await getClient().send(
      new GetQueueAttributesCommand({ QueueUrl: queueUrl, AttributeNames: ['All'] }),
    );
    return response.Attributes ?? {};
  }

  async function getQueueUrl(name: string): Promise<string> {
    const response = await getClient().send(new GetQueueUrlCommand({ QueueName: name }));
    if (!response.QueueUrl) throw new Error(`Queue ${name} has no URL.`);
    return response.QueueUrl;
  }

  async function listQueueUrls(prefix?: string): Promise<string[]> {
    const queueUrls: string[] = [];
    const pages = paginateListQueues({ client: getClient() }, { QueueNamePrefix: prefix });
    for await (const page of pages) {
      queueUrls.push(...(page.QueueUrls ?? []));
    }
    return queueUrls;
  }

  async function countQueues(): Promise<number> {
    return (await listQueueUrls()).length;
  }

  async function listQueues(prefix?: string): Promise<QueueSummary[]> {
    const queueUrls = await listQueueUrls(prefix || undefined);
    return Promise.all(
      queueUrls.map(async (queueUrl) => toQueueSummary(queueUrl, await getAttributes(queueUrl))),
    );
  }

  async function getQueue(name: string): Promise<QueueDetail> {
    const queueUrl = await getQueueUrl(name);
    const [attributes, tagsResponse] = await Promise.all([
      getAttributes(queueUrl),
      getClient().send(new ListQueueTagsCommand({ QueueUrl: queueUrl })),
    ]);
    return {
      ...toQueueSummary(queueUrl, attributes),
      attributes,
      tags: tagsResponse.Tags ?? {},
    };
  }

  async function createQueue(input: CreateQueueInput): Promise<string> {
    const response = await getClient().send(
      new CreateQueueCommand({
        QueueName: input.name,
        Attributes: input.attributes as Partial<Record<QueueAttributeName, string>> | undefined,
        tags: input.tags,
      }),
    );
    return response.QueueUrl ?? '';
  }

  async function updateQueueAttributes(
    name: string,
    attributes: Record<string, string>,
  ): Promise<void> {
    await getClient().send(
      new SetQueueAttributesCommand({
        QueueUrl: await getQueueUrl(name),
        Attributes: attributes as Partial<Record<QueueAttributeName, string>>,
      }),
    );
  }

  /** Replaces the queue's tags with the given set. */
  async function setQueueTags(name: string, tags: Record<string, string>): Promise<void> {
    const queueUrl = await getQueueUrl(name);
    const current = await getClient().send(new ListQueueTagsCommand({ QueueUrl: queueUrl }));
    const removedKeys = Object.keys(current.Tags ?? {}).filter((key) => !(key in tags));

    if (removedKeys.length > 0) {
      await getClient().send(new UntagQueueCommand({ QueueUrl: queueUrl, TagKeys: removedKeys }));
    }
    if (Object.keys(tags).length > 0) {
      await getClient().send(new TagQueueCommand({ QueueUrl: queueUrl, Tags: tags }));
    }
  }

  async function deleteQueue(name: string): Promise<void> {
    await getClient().send(new DeleteQueueCommand({ QueueUrl: await getQueueUrl(name) }));
  }

  async function purgeQueue(name: string): Promise<void> {
    await getClient().send(new PurgeQueueCommand({ QueueUrl: await getQueueUrl(name) }));
  }

  async function sendMessage(name: string, input: SendMessageInput): Promise<string> {
    const messageAttributes: Record<string, MessageAttributeValue> = {};
    for (const [attributeName, attribute] of Object.entries(input.attributes ?? {})) {
      messageAttributes[attributeName] = {
        DataType: attribute.dataType,
        StringValue: attribute.stringValue,
      };
    }

    const response = await getClient().send(
      new SendMessageCommand({
        QueueUrl: await getQueueUrl(name),
        MessageBody: input.body,
        DelaySeconds: input.delaySeconds,
        MessageGroupId: input.messageGroupId,
        MessageDeduplicationId: input.messageDeduplicationId,
        MessageAttributes: input.attributes ? messageAttributes : undefined,
      }),
    );
    return response.MessageId ?? '';
  }

  async function receiveMessages(
    name: string,
    input: ReceiveMessagesInput,
  ): Promise<ReceivedMessage[]> {
    const response = await getClient().send(
      new ReceiveMessageCommand({
        QueueUrl: await getQueueUrl(name),
        MaxNumberOfMessages: input.maxMessages,
        WaitTimeSeconds: input.waitTimeSeconds,
        VisibilityTimeout: input.visibilityTimeout,
        MessageSystemAttributeNames: ['All'],
        MessageAttributeNames: ['All'],
      }),
    );

    return (response.Messages ?? []).map((message) => ({
      messageId: message.MessageId ?? '',
      receiptHandle: message.ReceiptHandle ?? '',
      body: message.Body ?? '',
      md5OfBody: message.MD5OfBody ?? null,
      sentTimestamp: epochMillisecondsToIso(message.Attributes?.SentTimestamp),
      receiveCount: Number(message.Attributes?.ApproximateReceiveCount ?? 0),
      attributes: message.Attributes ?? {},
      messageAttributes: Object.fromEntries(
        Object.entries(message.MessageAttributes ?? {}).map(([attributeName, attribute]) => [
          attributeName,
          {
            dataType: attribute.DataType ?? 'String',
            stringValue: attribute.StringValue ?? null,
          },
        ]),
      ),
    }));
  }

  async function deleteMessage(name: string, receiptHandle: string): Promise<void> {
    await getClient().send(
      new DeleteMessageCommand({
        QueueUrl: await getQueueUrl(name),
        ReceiptHandle: receiptHandle,
      }),
    );
  }

  /** Looks the queue up first, so a missing queue answers 404 instead of empty graphs. */
  async function getMetrics(name: string, window: MetricWindow): Promise<MetricSeries[]> {
    await getQueueUrl(name);
    return getQueueMetrics(getCloudWatchClient(), name, window);
  }

  async function getQueueArn(name: string): Promise<string> {
    const queueUrl = await getQueueUrl(name);
    return (await getAttributes(queueUrl)).QueueArn ?? '';
  }

  async function listMoveTasks(name: string): Promise<MessageMoveTask[]> {
    return listMessageMoveTasks(getClient(), await getQueueArn(name));
  }

  async function startMoveTask(name: string, input: StartMessageMoveTaskInput): Promise<string> {
    return startMessageMoveTask(getClient(), await getQueueArn(name), input);
  }

  async function cancelMoveTask(taskHandle: string): Promise<number> {
    return cancelMessageMoveTask(getClient(), taskHandle);
  }

  /** The names of the queues that send their undeliverable messages to this one. */
  async function listDeadLetterSources(name: string): Promise<string[]> {
    const queueUrls = await listDeadLetterSourceUrls(getClient(), await getQueueUrl(name));
    return queueUrls.map(queueNameFromUrl);
  }

  return {
    countQueues,
    listQueues,
    getQueue,
    createQueue,
    updateQueueAttributes,
    setQueueTags,
    deleteQueue,
    purgeQueue,
    sendMessage,
    receiveMessages,
    deleteMessage,
    getMetrics,
    listMoveTasks,
    startMoveTask,
    cancelMoveTask,
    listDeadLetterSources,
  };
}

export type SqsService = ReturnType<typeof createSqsService>;
