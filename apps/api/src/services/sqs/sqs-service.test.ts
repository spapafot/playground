import {
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
  ListQueuesCommand,
  ReceiveMessageCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createSqsService, toQueueSummary } from './sqs-service.js';

const QUEUE_URL = 'https://sqs.us-east-1.amazonaws.com/000000000000/orders';
const FIFO_QUEUE_URL = 'https://sqs.us-east-1.amazonaws.com/000000000000/orders.fifo';

const sqsMock = mockClient(SQSClient);
const service = createSqsService(() => new SQSClient({ region: 'us-east-1' }));

describe('toQueueSummary', () => {
  it('should describe a standard queue without a deduplication setting', () => {
    const attributes = {
      QueueArn: 'arn:aws:sqs:us-east-1:000000000000:orders',
      CreatedTimestamp: '1794646122',
      ApproximateNumberOfMessages: '4',
      ApproximateNumberOfMessagesNotVisible: '1',
      SqsManagedSseEnabled: 'true',
    };

    const summary = toQueueSummary(QUEUE_URL, attributes);

    expect(summary).toMatchObject({
      name: 'orders',
      type: 'Standard',
      createdTimestamp: '2026-11-14T08:48:42.000Z',
      messagesAvailable: 4,
      messagesInFlight: 1,
      messagesDelayed: 0,
      encryption: 'Amazon SQS key (SSE-SQS)',
      contentBasedDeduplication: null,
    });
  });

  it('should describe a FIFO queue with its deduplication setting', () => {
    const summary = toQueueSummary(FIFO_QUEUE_URL, {
      FifoQueue: 'true',
      ContentBasedDeduplication: 'true',
    });

    expect(summary).toMatchObject({
      name: 'orders.fifo',
      type: 'FIFO',
      encryption: 'Disabled',
      contentBasedDeduplication: true,
    });
  });
});

describe('SQS service', () => {
  beforeEach(() => {
    sqsMock.reset();
  });

  it('should return an empty array when there are no queues', async () => {
    sqsMock.on(ListQueuesCommand).resolves({});

    const queues = await service.listQueues();

    expect(queues).toEqual([]);
  });

  it('should list queues from every page with their attributes', async () => {
    sqsMock
      .on(ListQueuesCommand)
      .resolvesOnce({ QueueUrls: [QUEUE_URL], NextToken: 'next' })
      .resolvesOnce({ QueueUrls: [FIFO_QUEUE_URL] });
    sqsMock.on(GetQueueAttributesCommand).resolves({ Attributes: {} });

    const queues = await service.listQueues();

    expect(queues.map((queue) => queue.name)).toEqual(['orders', 'orders.fifo']);
  });

  it('should convert received messages and their attributes', async () => {
    sqsMock.on(GetQueueUrlCommand).resolves({ QueueUrl: QUEUE_URL });
    sqsMock.on(ReceiveMessageCommand).resolves({
      Messages: [
        {
          MessageId: 'message-1',
          ReceiptHandle: 'handle-1',
          Body: '{"hello":1}',
          Attributes: { SentTimestamp: '1794646122416', ApproximateReceiveCount: '2' },
          MessageAttributes: { kind: { DataType: 'String', StringValue: 'test' } },
        },
      ],
    });

    const messages = await service.receiveMessages('orders', {
      maxMessages: 10,
      waitTimeSeconds: 0,
    });

    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      messageId: 'message-1',
      receiptHandle: 'handle-1',
      body: '{"hello":1}',
      sentTimestamp: '2026-11-14T08:48:42.416Z',
      receiveCount: 2,
      messageAttributes: { kind: { dataType: 'String', stringValue: 'test' } },
    });
  });

  it('should return no messages when the queue is empty', async () => {
    sqsMock.on(GetQueueUrlCommand).resolves({ QueueUrl: QUEUE_URL });
    sqsMock.on(ReceiveMessageCommand).resolves({});

    const messages = await service.receiveMessages('orders', {
      maxMessages: 10,
      waitTimeSeconds: 0,
    });

    expect(messages).toEqual([]);
  });
});
