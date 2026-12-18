import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import {
  ListBucketAnalyticsConfigurationsCommand,
  ListBucketMetricsConfigurationsCommand,
  PutBucketMetricsConfigurationCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestS3Context, withApiErrors } from '../s3-test-context.js';
import { createMetricsRoutes } from './routes.js';

const s3 = mockClient(S3Client);
const cloudWatch = mockClient(CloudWatchClient);
const routes = withApiErrors(createMetricsRoutes(createTestS3Context()));

describe('S3 metrics routes', () => {
  beforeEach(() => {
    s3.reset();
    cloudWatch.reset();
  });

  it('should list the metrics filters and the analytics configurations', async () => {
    s3.on(ListBucketMetricsConfigurationsCommand).resolves({
      MetricsConfigurationList: [{ Id: 'EntireBucket' }],
    });
    s3.on(ListBucketAnalyticsConfigurationsCommand).resolves({
      AnalyticsConfigurationList: [
        { Id: 'logs', Filter: { Prefix: 'logs/' }, StorageClassAnalysis: {} },
      ],
    });

    const { body } = await callRoute(routes, '/buckets/b/metrics');

    expect(body).toEqual({
      metricsFilters: {
        status: 'ok',
        value: [{ name: 'EntireBucket', filter: { prefix: '', tags: {} } }],
      },
      analyticsConfigurations: {
        status: 'ok',
        value: [{ name: 'logs', filter: { prefix: 'logs/', tags: {} }, export: null }],
      },
    });
  });

  it('should leave the filter out for metrics on the whole bucket', async () => {
    await callRoute(routes, '/buckets/b/metrics-filters', 'PUT', {
      name: 'EntireBucket',
      filter: { prefix: '', tags: {} },
    });

    const { input } = s3.commandCalls(PutBucketMetricsConfigurationCommand)[0]!.args[0];
    expect(input.MetricsConfiguration).toEqual({ Id: 'EntireBucket', Filter: undefined });
  });

  it('should refuse a name S3 does not take', async () => {
    const { status } = await callRoute(routes, '/buckets/b/metrics-filters', 'PUT', {
      name: 'entire bucket',
      filter: {},
    });

    expect(status).toBe(400);
  });

  it('should read the request metrics of one filter', async () => {
    cloudWatch.on(GetMetricDataCommand).resolves({
      MetricDataResults: [
        { Id: 'clientErrors', Timestamps: [new Date('2026-01-01T00:00:00Z')], Values: [2] },
      ],
    });

    const { body } = await callRoute(
      routes,
      '/buckets/b/metrics-filters/EntireBucket/request-metrics?startTime=0&endTime=3600000&period=60',
    );

    const { input } = cloudWatch.commandCalls(GetMetricDataCommand)[0]!.args[0];
    expect(input.MetricDataQueries?.[0]?.MetricStat?.Metric).toEqual({
      Namespace: 'AWS/S3',
      MetricName: 'AllRequests',
      Dimensions: [
        { Name: 'BucketName', Value: 'b' },
        { Name: 'FilterId', Value: 'EntireBucket' },
      ],
    });
    expect(body?.metrics).toContainEqual({
      id: 'clientErrors',
      label: '4xxErrors',
      points: [{ timestamp: '2026-01-01T00:00:00.000Z', value: 2 }],
    });
  });
});
