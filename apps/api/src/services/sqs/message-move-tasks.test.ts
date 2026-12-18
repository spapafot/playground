import {
  CancelMessageMoveTaskCommand,
  ListDeadLetterSourceQueuesCommand,
  ListMessageMoveTasksCommand,
  SQSClient,
  StartMessageMoveTaskCommand,
} from '@aws-sdk/client-sqs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  cancelMessageMoveTask,
  listDeadLetterSourceUrls,
  listMessageMoveTasks,
  startMessageMoveTask,
} from './message-move-tasks.js';

const DLQ_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders-dlq';
const DLQ_URL = 'https://sqs.us-east-1.amazonaws.com/000000000000/orders-dlq';
const TARGET_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders';

const sqsMock = mockClient(SQSClient);
const client = new SQSClient({ region: 'us-east-1' });

describe('message move tasks', () => {
  beforeEach(() => {
    sqsMock.reset();
  });

  it('should map a running and a finished task', async () => {
    // Arrange
    sqsMock.on(ListMessageMoveTasksCommand).resolves({
      Results: [
        {
          TaskHandle: 'handle-1',
          Status: 'RUNNING',
          SourceArn: DLQ_ARN,
          DestinationArn: TARGET_ARN,
          MaxNumberOfMessagesPerSecond: 5,
          ApproximateNumberOfMessagesMoved: 2,
          ApproximateNumberOfMessagesToMove: 9,
          StartedTimestamp: Date.parse('2026-12-08T09:00:00.000Z'),
        },
        { Status: 'COMPLETED', SourceArn: DLQ_ARN },
      ],
    });

    // Act
    const tasks = await listMessageMoveTasks(client, DLQ_ARN);

    // Assert
    expect(tasks).toEqual([
      {
        taskHandle: 'handle-1',
        status: 'RUNNING',
        sourceArn: DLQ_ARN,
        destinationArn: TARGET_ARN,
        maxMessagesPerSecond: 5,
        messagesMoved: 2,
        messagesToMove: 9,
        failureReason: null,
        startedAt: '2026-12-08T09:00:00.000Z',
      },
      {
        taskHandle: null,
        status: 'COMPLETED',
        sourceArn: DLQ_ARN,
        destinationArn: null,
        maxMessagesPerSecond: null,
        messagesMoved: 0,
        messagesToMove: null,
        failureReason: null,
        startedAt: null,
      },
    ]);
  });

  it('should start a task with only the settings the caller gave', async () => {
    // Arrange
    sqsMock.on(StartMessageMoveTaskCommand).resolves({ TaskHandle: 'handle-1' });

    // Act
    const taskHandle = await startMessageMoveTask(client, DLQ_ARN, {});

    // Assert
    expect(taskHandle).toBe('handle-1');
    expect(sqsMock.commandCalls(StartMessageMoveTaskCommand)[0]?.args[0].input).toEqual({
      SourceArn: DLQ_ARN,
      DestinationArn: undefined,
      MaxNumberOfMessagesPerSecond: undefined,
    });
  });

  it('should return how many messages had moved when a task is cancelled', async () => {
    // Arrange
    sqsMock
      .on(CancelMessageMoveTaskCommand, { TaskHandle: 'handle-1' })
      .resolves({ ApproximateNumberOfMessagesMoved: 3 });

    // Act
    const messagesMoved = await cancelMessageMoveTask(client, 'handle-1');

    // Assert
    expect(messagesMoved).toBe(3);
  });

  it('should list the source queues of every page', async () => {
    // Arrange
    sqsMock
      .on(ListDeadLetterSourceQueuesCommand)
      .resolvesOnce({ queueUrls: ['https://sqs/a'], NextToken: 'next' })
      .resolvesOnce({ queueUrls: ['https://sqs/b'] });

    // Act
    const queueUrls = await listDeadLetterSourceUrls(client, DLQ_URL);

    // Assert
    expect(queueUrls).toEqual(['https://sqs/a', 'https://sqs/b']);
  });
});
