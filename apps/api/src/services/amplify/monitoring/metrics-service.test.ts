import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { MetricSeries } from '../../shared/metric-data.js';
import { callRoute, createTestApp } from '../amplify-test-utils.js';
import { createMonitoringRoutes } from './routes.js';

const APP_ID = 'd1a2b3c4';
const START = Date.parse('2026-12-09T10:00:00Z');
const END = Date.parse('2026-12-09T11:00:00Z');
const cloudwatchMock = mockClient(CloudWatchClient);

function call(query: string) {
  return callRoute<{ metrics?: MetricSeries[] }>(
    createTestApp(createMonitoringRoutes),
    `/apps/${APP_ID}/metrics?${query}`,
  );
}

beforeEach(() => {
  cloudwatchMock.reset();
});

describe('Amplify metrics route', () => {
  it('should query the six AWS/AmplifyHosting metrics of the app', async () => {
    // Arrange
    cloudwatchMock.on(GetMetricDataCommand).resolves({
      MetricDataResults: [
        { Id: 'requests', Timestamps: [new Date('2026-12-09T10:05:00Z')], Values: [4] },
      ],
    });

    // Act
    const { status, body } = await call(`startTime=${START}&endTime=${END}&period=300`);

    // Assert
    expect(status).toBe(200);
    expect(body?.metrics?.map((series) => [series.id, series.label])).toEqual([
      ['requests', 'Requests'],
      ['bytesDownloaded', 'BytesDownloaded'],
      ['bytesUploaded', 'BytesUploaded'],
      ['errors4xx', '4xxErrors'],
      ['errors5xx', '5xxErrors'],
      ['latency', 'Latency'],
    ]);
    expect(body?.metrics?.[0]?.points).toEqual([
      { timestamp: '2026-12-09T10:05:00.000Z', value: 4 },
    ]);
    const queries =
      cloudwatchMock.commandCalls(GetMetricDataCommand)[0]?.args[0].input.MetricDataQueries;
    expect(queries?.[5]?.MetricStat).toEqual({
      Metric: {
        Namespace: 'AWS/AmplifyHosting',
        MetricName: 'Latency',
        Dimensions: [{ Name: 'App', Value: APP_ID }],
      },
      Period: 300,
      Stat: 'Average',
    });
  });

  it('should refuse a window that ends before it starts', async () => {
    const { status } = await call(`startTime=${END}&endTime=${START}&period=300`);

    expect(status).toBe(400);
  });
});
