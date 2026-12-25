import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import {
  GetBucketAnalyticsConfigurationCommand,
  GetBucketMetricsConfigurationCommand,
  ListBucketAnalyticsConfigurationsCommand,
  ListBucketMetricsConfigurationsCommand,
  PutBucketAnalyticsConfigurationCommand,
  PutBucketMetricsConfigurationCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { awsError, callRoute, createTestS3Context, withApiErrors } from '../s3-test-context.js';
import { createMetricsRoutes } from './routes.js';

const s3 = mockClient(S3Client);
const cloudWatch = mockClient(CloudWatchClient);
const routes = withApiErrors(createMetricsRoutes(createTestS3Context()));

describe('S3 metrics routes', () => {
  beforeEach(() => {
    s3.reset();
    cloudWatch.reset();
    const notFound = awsError('NoSuchConfiguration', 404);
    s3.on(GetBucketMetricsConfigurationCommand).rejects(notFound);
    s3.on(GetBucketAnalyticsConfigurationCommand).rejects(notFound);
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
        value: [{ name: 'EntireBucket', filter: { prefix: '', tags: {} }, accessPointArn: null }],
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

  it('should keep the access point of an edited filter', async () => {
    const accessPointArn = 'arn:aws:s3:us-east-1:000000000000:accesspoint/reports';
    s3.on(GetBucketMetricsConfigurationCommand).resolves({
      MetricsConfiguration: { Id: 'reports', Filter: { AccessPointArn: accessPointArn } },
    });
    const loaded = { name: 'reports', filter: { prefix: '', tags: {} }, accessPointArn };

    await callRoute(routes, '/buckets/b/metrics-filters', 'PUT', { ...loaded, loaded });
    await callRoute(routes, '/buckets/b/metrics-filters', 'PUT', {
      name: 'reports',
      filter: { prefix: '2026/', tags: {} },
      loaded,
    });

    const outdated = await callRoute(routes, '/buckets/b/metrics-filters', 'PUT', {
      ...loaded,
      loaded: { ...loaded, accessPointArn: null },
    });
    expect(outdated.status).toBe(409);
    const filters = s3
      .commandCalls(PutBucketMetricsConfigurationCommand)
      .map((call) => call.args[0].input.MetricsConfiguration?.Filter);
    expect(filters).toEqual([
      { AccessPointArn: accessPointArn },
      { And: { Prefix: '2026/', AccessPointArn: accessPointArn } },
    ]);
  });

  it('should not replace a filter that the page did not know', async () => {
    s3.on(GetBucketMetricsConfigurationCommand).resolves({
      MetricsConfiguration: { Id: 'reports', Filter: { Prefix: 'newer/' } },
    });
    const filter = { name: 'reports', filter: { prefix: '2026/', tags: {} } };
    const path = '/buckets/b/metrics-filters';

    const created = await callRoute(routes, path, 'PUT', { ...filter, loaded: null });
    const edited = await callRoute(routes, path, 'PUT', {
      ...filter,
      loaded: { ...filter, accessPointArn: null },
    });

    expect([created.status, edited.status]).toEqual([409, 409]);
    expect(created.body).toMatchObject({ error: { code: 'ConfigurationAlreadyExists' } });
    expect(edited.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
    expect(s3.commandCalls(PutBucketMetricsConfigurationCommand)).toHaveLength(0);
  });

  describe('Storage Class Analysis', () => {
    const path = '/buckets/b/analytics-configurations';
    const configuration = {
      name: 'logs',
      filter: { prefix: 'logs/', tags: {} },
      export: { bucket: 'reports', prefix: 'analysis' },
    };

    beforeEach(() => {
      s3.on(GetBucketAnalyticsConfigurationCommand).resolves({
        AnalyticsConfiguration: {
          Id: 'logs',
          Filter: { Prefix: 'logs/' },
          StorageClassAnalysis: {
            DataExport: {
              OutputSchemaVersion: 'V_1',
              Destination: {
                S3BucketDestination: {
                  Format: 'CSV',
                  Bucket: 'arn:aws:s3:::reports',
                  BucketAccountId: '111111111111',
                  Prefix: 'analysis',
                },
              },
            },
          },
        },
      });
    });

    it('should keep the account of the export bucket until the bucket changes', async () => {
      const newExport = { bucket: 'others', prefix: '' };

      await callRoute(routes, path, 'PUT', {
        ...configuration,
        export: { bucket: 'reports', prefix: 'other' },
        loaded: configuration,
      });
      await callRoute(routes, path, 'PUT', {
        ...configuration,
        export: newExport,
        loaded: configuration,
      });

      const accounts = s3
        .commandCalls(PutBucketAnalyticsConfigurationCommand)
        .map(
          (call) =>
            call.args[0].input.AnalyticsConfiguration?.StorageClassAnalysis?.DataExport?.Destination
              ?.S3BucketDestination?.BucketAccountId,
        );
      expect(accounts).toEqual(['111111111111', undefined]);
    });

    it('should not replace a configuration that the page did not know', async () => {
      const created = await callRoute(routes, path, 'PUT', { ...configuration, loaded: null });
      const edited = await callRoute(routes, path, 'PUT', {
        ...configuration,
        loaded: { ...configuration, export: null },
      });

      expect([created.status, edited.status]).toEqual([409, 409]);
      expect(s3.commandCalls(PutBucketAnalyticsConfigurationCommand)).toHaveLength(0);
    });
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
