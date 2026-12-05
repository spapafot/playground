import type { QueueDetail, ReceivedMessage } from '../../api/types';

/** Builds a queue as GET /api/sqs/queues/:name returns it, for tests. */
export function createQueueDetail(changes: Partial<QueueDetail> = {}): QueueDetail {
  const name = changes.name ?? 'orders';
  return {
    name,
    url: `https://sqs.us-east-1.amazonaws.com/000000000000/${name}`,
    arn: `arn:aws:sqs:us-east-1:000000000000:${name}`,
    type: 'Standard',
    createdTimestamp: '2026-11-14T08:00:00.000Z',
    lastModifiedTimestamp: '2026-11-14T08:00:00.000Z',
    messagesAvailable: 0,
    messagesInFlight: 0,
    messagesDelayed: 0,
    encryption: 'Amazon SQS key (SSE-SQS)',
    contentBasedDeduplication: null,
    attributes: {
      VisibilityTimeout: '30',
      MaximumMessageSize: '1048576',
      MessageRetentionPeriod: '345600',
      DelaySeconds: '0',
      ReceiveMessageWaitTimeSeconds: '0',
      SqsManagedSseEnabled: 'true',
    },
    tags: {},
    ...changes,
  };
}

/** Builds a message as POST /api/sqs/queues/:name/receive returns it, for tests. */
export function createReceivedMessage(index: number): ReceivedMessage {
  return {
    messageId: `message-${index}`,
    receiptHandle: `receipt-${index}`,
    body: `{"order":${index}}`,
    md5OfBody: `md5-${index}`,
    sentTimestamp: '2026-11-14T08:41:22.000Z',
    receiveCount: 1,
    attributes: { SenderId: '000000000000', ApproximateFirstReceiveTimestamp: '1794646882000' },
    messageAttributes: { source: { dataType: 'String', stringValue: 'checkout' } },
  };
}
