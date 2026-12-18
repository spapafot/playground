import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { getFunctionMetrics } from './function-metrics.js';

const FUNCTION_NAME = 'my-function';
const WINDOW = {
  startTime: new Date('2026-11-15T06:00:00.000Z'),
  endTime: new Date('2026-11-15T09:00:00.000Z'),
  period: 60,
};

const cloudWatchMock = mockClient(CloudWatchClient);
const client = new CloudWatchClient({ region: 'us-east-1' });

describe('getFunctionMetrics', () => {
  beforeEach(() => {
    cloudWatchMock.reset();
  });

  it('should query the Monitor metrics by function name for the window and period', async () => {
    // Arrange
    cloudWatchMock.on(GetMetricDataCommand).resolves({ MetricDataResults: [] });

    // Act
    await getFunctionMetrics(client, FUNCTION_NAME, WINDOW);

    // Assert
    const input = cloudWatchMock.commandCalls(GetMetricDataCommand)[0]?.args[0].input;
    expect(input?.StartTime).toEqual(WINDOW.startTime);
    expect(input?.EndTime).toEqual(WINDOW.endTime);
    expect(
      input?.MetricDataQueries?.map((query) => [
        query.Id,
        query.MetricStat?.Metric?.MetricName,
        query.MetricStat?.Stat,
      ]),
    ).toEqual([
      ['invocations', 'Invocations', 'Sum'],
      ['durationMinimum', 'Duration', 'Minimum'],
      ['durationAverage', 'Duration', 'Average'],
      ['durationMaximum', 'Duration', 'Maximum'],
      ['errors', 'Errors', 'Sum'],
      ['throttles', 'Throttles', 'Sum'],
      ['concurrentExecutions', 'ConcurrentExecutions', 'Maximum'],
      ['asyncEventAgeMinimum', 'AsyncEventAge', 'Minimum'],
      ['asyncEventAgeAverage', 'AsyncEventAge', 'Average'],
      ['asyncEventAgeMaximum', 'AsyncEventAge', 'Maximum'],
      ['asyncEventsReceived', 'AsyncEventsReceived', 'Sum'],
      ['asyncEventsDropped', 'AsyncEventsDropped', 'Sum'],
      ['destinationDeliveryFailures', 'DestinationDeliveryFailures', 'Sum'],
      ['deadLetterErrors', 'DeadLetterErrors', 'Sum'],
      ['iteratorAge', 'IteratorAge', 'Maximum'],
    ]);
    expect(input?.MetricDataQueries?.[0]?.MetricStat).toMatchObject({
      Metric: {
        Namespace: 'AWS/Lambda',
        Dimensions: [{ Name: 'FunctionName', Value: FUNCTION_NAME }],
      },
      Period: 60,
    });
  });

  it('should narrow the metrics to a version with the Resource dimension', async () => {
    // Arrange
    cloudWatchMock.on(GetMetricDataCommand).resolves({ MetricDataResults: [] });

    // Act
    await getFunctionMetrics(client, FUNCTION_NAME, WINDOW, `${FUNCTION_NAME}:3`);

    // Assert
    const input = cloudWatchMock.commandCalls(GetMetricDataCommand)[0]?.args[0].input;
    expect(input?.MetricDataQueries?.[0]?.MetricStat?.Metric?.Dimensions).toEqual([
      { Name: 'FunctionName', Value: FUNCTION_NAME },
      { Name: 'Resource', Value: `${FUNCTION_NAME}:3` },
    ]);
  });

  it('should return every series in widget order with ascending points', async () => {
    // Arrange
    cloudWatchMock.on(GetMetricDataCommand).resolves({
      MetricDataResults: [
        {
          Id: 'invocations',
          Timestamps: [new Date('2026-11-15T08:30:00.000Z'), new Date('2026-11-15T08:29:00.000Z')],
          Values: [1, 2],
        },
        { Id: 'errors', Timestamps: [new Date('2026-11-15T08:29:00.000Z')], Values: [1] },
      ],
    });

    // Act
    const metrics = await getFunctionMetrics(client, FUNCTION_NAME, WINDOW);

    // Assert
    expect(metrics.map((metric) => metric.id)).toEqual([
      'invocations',
      'durationMinimum',
      'durationAverage',
      'durationMaximum',
      'errors',
      'throttles',
      'concurrentExecutions',
      'asyncEventAgeMinimum',
      'asyncEventAgeAverage',
      'asyncEventAgeMaximum',
      'asyncEventsReceived',
      'asyncEventsDropped',
      'destinationDeliveryFailures',
      'deadLetterErrors',
      'iteratorAge',
    ]);
    expect(metrics[0]).toEqual({
      id: 'invocations',
      label: 'Invocations',
      points: [
        { timestamp: '2026-11-15T08:29:00.000Z', value: 2 },
        { timestamp: '2026-11-15T08:30:00.000Z', value: 1 },
      ],
    });
    expect(metrics.find((metric) => metric.id === 'errors')?.points).toEqual([
      { timestamp: '2026-11-15T08:29:00.000Z', value: 1 },
    ]);
    // The emulator publishes no Throttles datapoints, so the series stays empty
    expect(metrics.find((metric) => metric.id === 'throttles')?.points).toEqual([]);
  });

  it('should follow NextToken and merge the pages of each series in ascending order', async () => {
    // Arrange
    cloudWatchMock
      .on(GetMetricDataCommand)
      .resolvesOnce({
        MetricDataResults: [
          { Id: 'invocations', Timestamps: [new Date('2026-11-15T08:30:00.000Z')], Values: [3] },
        ],
        NextToken: 'page-2',
      })
      .resolvesOnce({
        MetricDataResults: [
          { Id: 'invocations', Timestamps: [new Date('2026-11-15T08:29:00.000Z')], Values: [2] },
          { Id: 'errors', Timestamps: [new Date('2026-11-15T08:29:00.000Z')], Values: [1] },
        ],
      });

    // Act
    const metrics = await getFunctionMetrics(client, FUNCTION_NAME, WINDOW);

    // Assert
    const calls = cloudWatchMock.commandCalls(GetMetricDataCommand);
    expect(calls.map((call) => call.args[0].input.NextToken)).toEqual([undefined, 'page-2']);
    expect(metrics[0]?.points).toEqual([
      { timestamp: '2026-11-15T08:29:00.000Z', value: 2 },
      { timestamp: '2026-11-15T08:30:00.000Z', value: 3 },
    ]);
    expect(metrics.find((metric) => metric.id === 'errors')?.points).toEqual([
      { timestamp: '2026-11-15T08:29:00.000Z', value: 1 },
    ]);
  });

  it('should stop paging when a NextToken comes back a second time', async () => {
    // Arrange
    cloudWatchMock.on(GetMetricDataCommand).resolves({
      MetricDataResults: [],
      NextToken: 'same-token',
    });

    // Act
    await getFunctionMetrics(client, FUNCTION_NAME, WINDOW);

    // Assert
    expect(cloudWatchMock.commandCalls(GetMetricDataCommand)).toHaveLength(2);
  });
});
