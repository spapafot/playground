import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import { createHttpMetricsService } from './http-metrics-service.js';
import { createHttpMetricsRoutes, HTTP_STAGE_METRICS_PATH } from './routes.js';

const cloudwatchMock = mockClient(CloudWatchClient);
const routes = new Hono().route(
  HTTP_STAGE_METRICS_PATH,
  createHttpMetricsRoutes(createHttpMetricsService(createTestApigatewayContext())),
);
const START = Date.parse('2026-12-19T08:00:00Z');
const END = Date.parse('2026-12-19T09:00:00Z');

beforeEach(() => cloudwatchMock.reset());

describe('HTTP API stage metrics', () => {
  it('should read the stage metrics by API ID and stage', async () => {
    // Arrange
    cloudwatchMock.on(GetMetricDataCommand).resolves({
      MetricDataResults: [
        { Id: 'count', Timestamps: [new Date('2026-12-19T08:30:00Z')], Values: [3] },
      ],
    });

    // Act
    const response = await routes.request(
      `/http-apis/a1b2/stages/%24default/metrics?startTime=${START}&endTime=${END}&period=60`,
    );

    // Assert
    const body = (await response.json()) as { metrics: { id: string; points: unknown[] }[] };
    expect(body.metrics.map((series) => series.id)).toEqual([
      'count',
      'errors4xx',
      'errors5xx',
      'latency',
      'dataProcessed',
    ]);
    expect(body.metrics[0]?.points).toEqual([{ timestamp: '2026-12-19T08:30:00.000Z', value: 3 }]);
    const query = cloudwatchMock.commandCalls(GetMetricDataCommand)[0]?.args[0].input;
    expect(query?.MetricDataQueries?.[0]?.MetricStat?.Metric?.Dimensions).toEqual([
      { Name: 'ApiId', Value: 'a1b2' },
      { Name: 'Stage', Value: '$default' },
    ]);
  });

  it('should refuse a window that ends before it starts', async () => {
    // Act
    const response = await routes.request(
      `/http-apis/a1b2/stages/dev/metrics?startTime=${END}&endTime=${START}&period=60`,
    );

    // Assert
    expect(response.status).toBe(400);
  });
});
