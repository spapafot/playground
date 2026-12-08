import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { getQueueMetrics } from './queue-metrics.js';

const QUEUE_NAME = 'orders';
const WINDOW = {
  startTime: new Date('2026-12-08T06:00:00.000Z'),
  endTime: new Date('2026-12-08T07:00:00.000Z'),
  period: 60,
};

const cloudWatchMock = mockClient(CloudWatchClient);
const client = new CloudWatchClient({ region: 'us-east-1' });

describe('getQueueMetrics', () => {
  beforeEach(() => {
    cloudWatchMock.reset();
  });

  it('should query the nine queue metrics by queue name with their statistics', async () => {
    // Arrange
    cloudWatchMock.on(GetMetricDataCommand).resolves({ MetricDataResults: [] });

    // Act
    await getQueueMetrics(client, QUEUE_NAME, WINDOW);

    // Assert
    const input = cloudWatchMock.commandCalls(GetMetricDataCommand)[0]?.args[0].input;
    expect(input?.StartTime).toEqual(WINDOW.startTime);
    expect(input?.EndTime).toEqual(WINDOW.endTime);
    expect(
      input?.MetricDataQueries?.map((query) => [
        query.MetricStat?.Metric?.MetricName,
        query.MetricStat?.Stat,
      ]),
    ).toEqual([
      ['ApproximateNumberOfMessagesVisible', 'Average'],
      ['ApproximateAgeOfOldestMessage', 'Maximum'],
      ['ApproximateNumberOfMessagesNotVisible', 'Average'],
      ['ApproximateNumberOfMessagesDelayed', 'Average'],
      ['NumberOfMessagesSent', 'Sum'],
      ['NumberOfMessagesReceived', 'Sum'],
      ['NumberOfMessagesDeleted', 'Sum'],
      ['NumberOfEmptyReceives', 'Sum'],
      ['SentMessageSize', 'Average'],
    ]);
    expect(input?.MetricDataQueries?.[0]?.MetricStat).toMatchObject({
      Metric: { Namespace: 'AWS/SQS', Dimensions: [{ Name: 'QueueName', Value: QUEUE_NAME }] },
      Period: 60,
    });
  });

  it('should merge pages into ascending series and keep metrics without data', async () => {
    // Arrange
    cloudWatchMock
      .on(GetMetricDataCommand)
      .resolvesOnce({
        MetricDataResults: [
          {
            Id: 'messagesSent',
            Timestamps: [new Date('2026-12-08T06:02:00.000Z')],
            Values: [3],
          },
        ],
        NextToken: 'page-2',
      })
      .resolvesOnce({
        MetricDataResults: [
          {
            Id: 'messagesSent',
            Timestamps: [new Date('2026-12-08T06:01:00.000Z')],
            Values: [2],
          },
        ],
      });

    // Act
    const metrics = await getQueueMetrics(client, QUEUE_NAME, WINDOW);

    // Assert
    expect(metrics).toHaveLength(9);
    expect(metrics.find((metric) => metric.id === 'messagesSent')).toEqual({
      id: 'messagesSent',
      label: 'NumberOfMessagesSent',
      points: [
        { timestamp: '2026-12-08T06:01:00.000Z', value: 2 },
        { timestamp: '2026-12-08T06:02:00.000Z', value: 3 },
      ],
    });
    expect(metrics.find((metric) => metric.id === 'emptyReceives')?.points).toEqual([]);
  });

  it('should stop paging when the same token comes back', async () => {
    // Arrange
    cloudWatchMock
      .on(GetMetricDataCommand)
      .resolves({ MetricDataResults: [], NextToken: 'same-token' });

    // Act
    await getQueueMetrics(client, QUEUE_NAME, WINDOW);

    // Assert
    expect(cloudWatchMock.commandCalls(GetMetricDataCommand)).toHaveLength(2);
  });
});
