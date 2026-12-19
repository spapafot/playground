import {
  CloudWatchClient,
  GetMetricDataCommand,
  GetMetricStatisticsCommand,
  ListMetricsCommand,
} from '@aws-sdk/client-cloudwatch';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { isPercentile, isStatistic } from './metric-statistics.js';
import { createMetricsService, toMetricSummary } from './metrics-service.js';

const NAMESPACE = 'Playground/orders';
const FIRST_MINUTE = new Date('2026-11-15T08:00:00.000Z');
const SECOND_MINUTE = new Date('2026-11-15T08:01:00.000Z');
const THIRD_MINUTE = new Date('2026-11-15T08:02:00.000Z');

const cloudwatchMock = mockClient(CloudWatchClient);
const service = createMetricsService(() => new CloudWatchClient({ region: 'us-east-1' }));

const query = {
  id: 'm0',
  namespace: NAMESPACE,
  metricName: 'Latency',
  dimensions: [{ name: 'Api', value: 'orders' }],
  stat: 'Average',
  period: 60,
};

describe('metrics service', () => {
  beforeEach(() => {
    cloudwatchMock.reset();
  });

  describe('toMetricSummary', () => {
    it('should map the namespace, name and dimensions', () => {
      expect(
        toMetricSummary({
          Namespace: NAMESPACE,
          MetricName: 'Latency',
          Dimensions: [{ Name: 'Api', Value: 'orders' }],
        }),
      ).toEqual({
        namespace: NAMESPACE,
        metricName: 'Latency',
        dimensions: [{ name: 'Api', value: 'orders' }],
      });
    });
  });

  describe('listMetrics', () => {
    it('should follow every page and pass the namespace', async () => {
      // Arrange
      cloudwatchMock
        .on(ListMetricsCommand)
        .resolvesOnce({ Metrics: [{ Namespace: NAMESPACE, MetricName: 'A' }], NextToken: 't' })
        .resolvesOnce({ Metrics: [{ Namespace: NAMESPACE, MetricName: 'B' }] });

      // Act
      const metrics = await service.listMetrics(NAMESPACE);

      // Assert
      expect(metrics.map((metric) => metric.metricName)).toEqual(['A', 'B']);
      // The paginator reuses one input object, so only the namespace is checked
      expect(cloudwatchMock.commandCalls(ListMetricsCommand)[0]?.args[0].input).toMatchObject({
        Namespace: NAMESPACE,
      });
    });
  });

  describe('getMetricData', () => {
    it('should send one MetricStat query per series, ascending', async () => {
      // Arrange
      cloudwatchMock.on(GetMetricDataCommand).resolves({ MetricDataResults: [] });
      const startTime = new Date('2026-11-15T07:00:00.000Z');
      const endTime = new Date('2026-11-15T08:00:00.000Z');

      // Act
      await service.getMetricData({ startTime, endTime, queries: [query] });

      // Assert
      expect(cloudwatchMock.commandCalls(GetMetricDataCommand)[0]?.args[0].input).toEqual({
        StartTime: startTime,
        EndTime: endTime,
        ScanBy: 'TimestampAscending',
        NextToken: undefined,
        MetricDataQueries: [
          {
            Id: 'm0',
            Label: undefined,
            ReturnData: true,
            MetricStat: {
              Metric: {
                Namespace: NAMESPACE,
                MetricName: 'Latency',
                Dimensions: [{ Name: 'Api', Value: 'orders' }],
              },
              Period: 60,
              Stat: 'Average',
            },
          },
        ],
      });
    });

    it('should merge pages into ascending points and label series by the emulator label', async () => {
      // Arrange
      cloudwatchMock
        .on(GetMetricDataCommand)
        .resolvesOnce({
          MetricDataResults: [
            { Id: 'm0', Label: 'Latency', Timestamps: [THIRD_MINUTE], Values: [3] },
          ],
          NextToken: 'next',
        })
        .resolvesOnce({
          MetricDataResults: [
            { Id: 'm0', Timestamps: [SECOND_MINUTE, FIRST_MINUTE], Values: [2, 1] },
          ],
        });

      // Act
      const results = await service.getMetricData({
        startTime: FIRST_MINUTE,
        endTime: THIRD_MINUTE,
        queries: [query],
      });

      // Assert
      expect(results).toEqual([
        {
          id: 'm0',
          label: 'Latency',
          points: [
            { timestamp: FIRST_MINUTE.toISOString(), value: 1 },
            { timestamp: SECOND_MINUTE.toISOString(), value: 2 },
            { timestamp: THIRD_MINUTE.toISOString(), value: 3 },
          ],
        },
      ]);
    });

    it('should stop paging when the same token comes back', async () => {
      // Arrange
      cloudwatchMock
        .on(GetMetricDataCommand)
        .resolvesOnce({
          MetricDataResults: [{ Id: 'm0', Timestamps: [FIRST_MINUTE], Values: [1] }],
          NextToken: 'same',
        })
        .resolves({ MetricDataResults: [], NextToken: 'same' });

      // Act
      const results = await service.getMetricData({
        startTime: FIRST_MINUTE,
        endTime: THIRD_MINUTE,
        queries: [query],
      });

      // Assert
      expect(cloudwatchMock.commandCalls(GetMetricDataCommand)).toHaveLength(2);
      expect(results[0]?.points).toEqual([{ timestamp: FIRST_MINUTE.toISOString(), value: 1 }]);
    });

    it('should answer an empty series for a query without data, keeping its own label', async () => {
      // Arrange
      cloudwatchMock.on(GetMetricDataCommand).resolves({ MetricDataResults: [] });

      // Act
      const results = await service.getMetricData({
        startTime: FIRST_MINUTE,
        endTime: THIRD_MINUTE,
        queries: [{ ...query, label: 'Orders latency' }],
      });

      // Assert
      expect(results).toEqual([{ id: 'm0', label: 'Orders latency', points: [] }]);
    });

    it('should send expressions with their period and leave out metrics that return no data', async () => {
      // Arrange
      cloudwatchMock.on(GetMetricDataCommand).resolves({
        MetricDataResults: [{ Id: 'e1', Label: 'double', Timestamps: [FIRST_MINUTE], Values: [4] }],
      });

      // Act
      const results = await service.getMetricData({
        startTime: FIRST_MINUTE,
        endTime: THIRD_MINUTE,
        queries: [
          { ...query, returnData: false },
          { id: 'e1', expression: 'm0 * 2', label: 'double' },
          { id: 'q1', expression: 'SELECT AVG(Latency) FROM "Playground/orders"', period: 300 },
        ],
      });

      // Assert
      const sent = cloudwatchMock.commandCalls(GetMetricDataCommand)[0]?.args[0].input;
      expect(sent?.MetricDataQueries?.[0]).toMatchObject({ Id: 'm0', ReturnData: false });
      expect(sent?.MetricDataQueries?.[1]).toEqual({
        Id: 'e1',
        Label: 'double',
        ReturnData: true,
        Expression: 'm0 * 2',
        Period: undefined,
      });
      expect(sent?.MetricDataQueries?.[2]).toMatchObject({ Id: 'q1', Period: 300 });
      expect(results.map((series) => series.id)).toEqual(['e1', 'q1']);
    });

    it('should answer one series per metric a search finds, with ids made unique', async () => {
      // Arrange
      cloudwatchMock.on(GetMetricDataCommand).resolves({
        MetricDataResults: [
          { Id: 's1', Label: 'Latency orders', Timestamps: [FIRST_MINUTE], Values: [1] },
          { Id: 's1', Label: 'Latency users', Timestamps: [FIRST_MINUTE], Values: [2] },
        ],
      });

      // Act
      const results = await service.getMetricData({
        startTime: FIRST_MINUTE,
        endTime: THIRD_MINUTE,
        queries: [{ id: 's1', expression: "SEARCH('Latency', 'Average', 60)", label: 'Ignored' }],
      });

      // Assert
      expect(results.map(({ id, label }) => ({ id, label }))).toEqual([
        { id: 's1', label: 'Latency orders' },
        { id: 's1_2', label: 'Latency users' },
      ]);
    });

    it('should keep apart the series of one page that a labelled query gives the same label', async () => {
      // Arrange
      cloudwatchMock.on(GetMetricDataCommand).resolves({
        MetricDataResults: [
          { Id: 'q1', Label: 'Mine', Timestamps: [FIRST_MINUTE], Values: [1] },
          { Id: 'q1', Label: 'Mine', Timestamps: [FIRST_MINUTE], Values: [2] },
        ],
      });

      // Act
      const results = await service.getMetricData({
        startTime: FIRST_MINUTE,
        endTime: THIRD_MINUTE,
        queries: [{ id: 'q1', expression: 'SELECT AVG(Latency) FROM "x" GROUP BY Api' }],
      });

      // Assert
      expect(results.map(({ id, points }) => ({ id, values: points.map((p) => p.value) }))).toEqual(
        [
          { id: 'q1', values: [1] },
          { id: 'q1_2', values: [2] },
        ],
      );
    });

    it('should pass on the messages CloudWatch returns with a series', async () => {
      // Arrange
      const denied = 'Access denied when getting data.';
      cloudwatchMock.on(GetMetricDataCommand).resolves({
        MetricDataResults: [
          {
            Id: 'q1',
            Timestamps: [],
            Values: [],
            StatusCode: 'Forbidden',
            Messages: [{ Code: 'Forbidden', Value: denied }],
          },
          { Id: 'm1', Label: 'Latency', Timestamps: [FIRST_MINUTE], Values: [1], Messages: [] },
        ],
      });

      // Act
      const results = await service.getMetricData({
        startTime: FIRST_MINUTE,
        endTime: THIRD_MINUTE,
        queries: [
          { id: 'q1', expression: "LAMBDA('orders-source')" },
          { ...query, id: 'm1' },
        ],
      });

      // Assert
      expect(results[0]).toEqual({ id: 'q1', label: 'q1', points: [], messages: [denied] });
      expect(results[1]).not.toHaveProperty('messages');
    });
  });
});

describe('metric units', () => {
  beforeEach(() => {
    cloudwatchMock.reset();
  });

  it('should read each unit from one statistics bucket over the whole window', async () => {
    // Arrange
    cloudwatchMock
      .on(GetMetricStatisticsCommand)
      .resolvesOnce({ Datapoints: [{ SampleCount: 2, Unit: 'Milliseconds' }] })
      .resolvesOnce({ Datapoints: [] })
      .resolvesOnce({ Datapoints: [{ SampleCount: 1, Unit: 'None' }] });
    const metric = { namespace: NAMESPACE, metricName: 'Latency', dimensions: [] };

    // Act
    const units = await service.getMetricUnits({
      startTime: FIRST_MINUTE,
      endTime: new Date(FIRST_MINUTE.getTime() + 90_000),
      metrics: [metric, metric, metric],
    });

    // Assert
    expect(units).toEqual(['Milliseconds', null, null]);
    expect(cloudwatchMock.commandCalls(GetMetricStatisticsCommand)[0]?.args[0].input).toMatchObject(
      { Namespace: NAMESPACE, Period: 120, Statistics: ['SampleCount'] },
    );
  });
});

describe('metric statistics', () => {
  it.each(['SampleCount', 'Average', 'Sum', 'Minimum', 'Maximum', 'p90', 'p99.9', 'p100'])(
    'should accept %s',
    (statistic) => {
      expect(isStatistic(statistic)).toBe(true);
    },
  );

  it.each(['Avg', 'p', 'p101', 'p9.999', 'tm99'])('should reject %s', (statistic) => {
    expect(isStatistic(statistic)).toBe(false);
  });

  it('should treat only percentiles as extended statistics', () => {
    expect(isPercentile('p50')).toBe(true);
    expect(isPercentile('Average')).toBe(false);
  });
});
