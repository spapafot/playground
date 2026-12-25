import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import {
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
  ListQueuesCommand,
  ListQueueTagsCommand,
  ReceiveMessageCommand,
  SetQueueAttributesCommand,
  SQSClient,
  TagQueueCommand,
  UntagQueueCommand,
} from '@aws-sdk/client-sqs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createSqsService, toQueueSummary } from './sqs-service.js';

const QUEUE_URL = 'https://sqs.us-east-1.amazonaws.com/000000000000/orders';
const FIFO_QUEUE_URL = 'https://sqs.us-east-1.amazonaws.com/000000000000/orders.fifo';

const sqsMock = mockClient(SQSClient);
const cloudWatchMock = mockClient(CloudWatchClient);
const service = createSqsService(
  () => new SQSClient({ region: 'us-east-1' }),
  () => new CloudWatchClient({ region: 'us-east-1' }),
);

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
    cloudWatchMock.reset();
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

  describe('updateQueue', () => {
    beforeEach(() => {
      sqsMock.on(GetQueueUrlCommand).resolves({ QueueUrl: QUEUE_URL });
      sqsMock.on(SetQueueAttributesCommand).resolves({});
      sqsMock.on(TagQueueCommand).resolves({});
      sqsMock.on(UntagQueueCommand).resolves({});
    });

    it('should send only the attributes of the request, as SQS keeps the others', async () => {
      // Act
      await service.updateQueue('orders', { attributes: { DelaySeconds: '5' } });

      // Assert
      expect(sqsMock.commandCalls(SetQueueAttributesCommand)[0]?.args[0].input).toEqual({
        QueueUrl: QUEUE_URL,
        Attributes: { DelaySeconds: '5' },
      });
      expect(sqsMock.commandCalls(ListQueueTagsCommand)).toHaveLength(0);
    });

    it('should save tags alone, and keep one that was added since', async () => {
      // Arrange
      sqsMock
        .on(ListQueueTagsCommand)
        .resolves({ Tags: { team: 'a', added: 'cli', 'aws:owner': 'stack' } });

      // Act
      await service.updateQueue('orders', {
        attributes: {},
        tags: { env: 'dev' },
        loaded: { tags: { team: 'a', 'aws:owner': 'stack' } },
      });

      // Assert
      expect(sqsMock.commandCalls(UntagQueueCommand)[0]?.args[0].input.TagKeys).toEqual(['team']);
      expect(sqsMock.commandCalls(TagQueueCommand)[0]?.args[0].input.Tags).toEqual({ env: 'dev' });
      expect(sqsMock.commandCalls(SetQueueAttributesCommand)).toHaveLength(0);
    });

    it('should set the tags back when SQS refuses the attributes', async () => {
      // Arrange
      sqsMock.on(ListQueueTagsCommand).resolves({ Tags: { team: 'a', env: 'dev' } });
      sqsMock.on(SetQueueAttributesCommand).rejects(new Error('Invalid attribute'));

      // Act
      const update = service.updateQueue('orders', {
        attributes: { DelaySeconds: '5000' },
        tags: { env: 'prod', owner: 'b' },
      });

      // Assert
      await expect(update).rejects.toThrow(/^Invalid attribute$/);
      expect(sqsMock.commandCalls(UntagQueueCommand)[1]?.args[0].input.TagKeys).toEqual(['owner']);
      expect(sqsMock.commandCalls(TagQueueCommand)[1]?.args[0].input.Tags).toEqual({
        team: 'a',
        env: 'dev',
      });
    });

    it.each([
      ['Policy', 'The access policy'],
      ['RedrivePolicy', 'The dead-letter queue'],
      ['RedriveAllowPolicy', 'The redrive allow policy'],
    ])('should refuse a new %s when it changed since', async (attribute, subject) => {
      // Arrange
      sqsMock.on(GetQueueAttributesCommand).resolves({ Attributes: { [attribute]: '{"a":2}' } });

      // Act
      const update = service.updateQueue('orders', {
        attributes: { [attribute]: '{"a":3}' },
        tags: { team: 'a' },
        loaded: { attributes: { [attribute]: '{"a":1}' }, tags: {} },
      });

      // Assert
      await expect(update).rejects.toMatchObject({
        name: 'ChangedSinceOpened',
        message: expect.stringContaining(subject) as string,
      });
      expect(sqsMock.commandCalls(SetQueueAttributesCommand)).toHaveLength(0);
      expect(sqsMock.commandCalls(TagQueueCommand)).toHaveLength(0);
    });

    it('should not mind a policy that changed when the request does not replace it', async () => {
      // Arrange
      sqsMock.on(GetQueueAttributesCommand).resolves({ Attributes: { Policy: '{"a":2}' } });

      // Act
      await service.updateQueue('orders', {
        attributes: { DelaySeconds: '5' },
        loaded: { attributes: { Policy: '{"a":1}' } },
      });

      // Assert
      expect(sqsMock.commandCalls(SetQueueAttributesCommand)).toHaveLength(1);
    });
  });

  describe('getMetrics', () => {
    const window = {
      startTime: new Date('2026-12-08T08:00:00.000Z'),
      endTime: new Date('2026-12-08T09:00:00.000Z'),
      period: 60,
    };

    it('should read the queue metrics once the queue is found', async () => {
      // Arrange
      sqsMock.on(GetQueueUrlCommand).resolves({ QueueUrl: QUEUE_URL });
      cloudWatchMock.on(GetMetricDataCommand).resolves({ MetricDataResults: [] });

      // Act
      const metrics = await service.getMetrics('orders', window);

      // Assert
      expect(metrics.map((metric) => metric.id)).toContain('messagesSent');
      expect(sqsMock.commandCalls(GetQueueUrlCommand)[0]?.args[0].input).toEqual({
        QueueName: 'orders',
      });
    });

    it('should not read metrics for a queue that does not exist', async () => {
      // Arrange
      sqsMock.on(GetQueueUrlCommand).rejects(
        Object.assign(new Error('The specified queue does not exist.'), {
          name: 'QueueDoesNotExist',
        }),
      );

      // Act
      const result = service.getMetrics('missing', window);

      // Assert
      await expect(result).rejects.toMatchObject({ name: 'QueueDoesNotExist' });
      expect(cloudWatchMock.commandCalls(GetMetricDataCommand)).toHaveLength(0);
    });
  });
});
