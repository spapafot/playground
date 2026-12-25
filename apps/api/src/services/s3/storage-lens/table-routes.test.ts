import {
  GetStorageLensConfigurationCommand,
  ListStorageLensConfigurationsCommand,
  ListTagsForResourceCommand,
  PutStorageLensConfigurationCommand,
  S3TablesClient,
  TagResourceCommand,
  UntagResourceCommand,
  type StorageLensConfiguration,
} from '@aws-sdk/client-s3tables';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  awsError,
  callRoute,
  createTestAreaContext,
  TEST_ACCOUNT_ID,
  withApiErrors,
} from '../shared/area-test-context.js';
import type { TableDashboardSettings } from './table-dashboard-settings.js';
import { createTableStorageLensRoutes } from './table-routes.js';

const tablesMock = mockClient(S3TablesClient);
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/report';
const BUCKET_ARN = `arn:aws:s3tables:us-east-1:${TEST_ACCOUNT_ID}:bucket/analytics`;
const DASHBOARD_ARN = `arn:aws:s3tables:us-east-1:${TEST_ACCOUNT_ID}:storage-lens/tables`;
const BASIC_SETTINGS: TableDashboardSettings = {
  isEnabled: true,
  scope: { mode: 'all', tableBuckets: [] },
  metricCategories: [],
  isCloudWatchPublished: false,
  metricsExport: null,
  tableExport: null,
};
const FULL_SETTINGS: TableDashboardSettings = {
  isEnabled: false,
  scope: { mode: 'include', tableBuckets: ['analytics'] },
  metricCategories: ['storage', 'activity', 'maintenance'],
  isCloudWatchPublished: true,
  metricsExport: {
    format: 'Parquet',
    bucketName: 'report-bucket',
    prefix: 'lens',
    encryption: 'SSE-S3',
  },
  tableExport: { encryption: 'SSE-KMS', kmsKeyArn: KEY_ARN },
};
const FULL_CONFIGURATION: StorageLensConfiguration = {
  id: 'tables',
  isEnabled: false,
  advancedMetricsCategories: ['StorageMetrics', 'ActivityMetrics', 'MaintenanceMetrics'],
  include: { tableBuckets: [BUCKET_ARN] },
  dataExport: {
    cloudWatchMetrics: { isEnabled: true },
    s3BucketDestination: {
      format: 'Parquet',
      outputSchemaVersion: 'V_1',
      accountId: TEST_ACCOUNT_ID,
      arn: 'arn:aws:s3:::report-bucket',
      prefix: 'lens',
      encryption: { sseAlgorithm: 'AES256' },
    },
    storageLensTableDestination: {
      isEnabled: true,
      encryption: { sseAlgorithm: 'aws:kms', kmsKeyArn: KEY_ARN },
    },
  },
};

function routes() {
  return withApiErrors(createTableStorageLensRoutes(createTestAreaContext()));
}

function storedRequest() {
  return tablesMock.commandCalls(PutStorageLensConfigurationCommand)[0]?.args[0].input;
}

describe('S3 Storage Lens for Tables routes', () => {
  beforeEach(() => {
    tablesMock.reset();
    tablesMock.on(PutStorageLensConfigurationCommand).resolves({ arn: DASHBOARD_ARN });
    tablesMock.on(ListTagsForResourceCommand).resolves({ tags: {} });
    tablesMock.on(GetStorageLensConfigurationCommand).rejects(awsError('NotFoundException', 404));
  });

  it('should list dashboards of every page', async () => {
    tablesMock
      .on(ListStorageLensConfigurationsCommand)
      .resolvesOnce({
        nextToken: 'next',
        storageLensConfigurations: [
          { id: 'a', storageLensArn: 'arn:a', homeRegion: 'us-east-1', isEnabled: true },
        ],
      })
      .resolvesOnce({
        storageLensConfigurations: [{ id: 'b', storageLensArn: 'arn:b', homeRegion: 'us-east-1' }],
      });

    const { body } = await callRoute(routes(), '/storage-lens-tables');

    expect(body).toEqual({
      dashboards: [
        { name: 'a', arn: 'arn:a', homeRegion: 'us-east-1', isEnabled: true },
        { name: 'b', arn: 'arn:b', homeRegion: 'us-east-1', isEnabled: false },
      ],
    });
  });

  it('should send the table buckets, the advanced metrics and every destination', async () => {
    const { status } = await callRoute(routes(), '/storage-lens-tables', 'POST', {
      name: 'tables',
      settings: FULL_SETTINGS,
      tags: { team: 's3' },
    });

    expect(status).toBe(201);
    expect(storedRequest()).toEqual({
      storageLensId: 'tables',
      tags: { team: 's3' },
      storageLensConfiguration: FULL_CONFIGURATION,
    });
  });

  it('should send no data export when the dashboard has no destination', async () => {
    await callRoute(routes(), '/storage-lens-tables', 'POST', {
      name: 'basic',
      settings: BASIC_SETTINGS,
    });

    expect(storedRequest()).toEqual({
      storageLensId: 'basic',
      storageLensConfiguration: { id: 'basic', isEnabled: true, advancedMetricsCategories: [] },
    });
  });

  it('should refuse a name that is taken instead of replacing the dashboard', async () => {
    tablesMock.on(GetStorageLensConfigurationCommand).resolves({
      storageLensConfiguration: { id: 'taken', isEnabled: true, advancedMetricsCategories: [] },
    });

    const { status } = await callRoute(routes(), '/storage-lens-tables', 'POST', {
      name: 'taken',
      settings: BASIC_SETTINGS,
    });

    expect(status).toBe(409);
    expect(storedRequest()).toBeUndefined();
  });

  it('should read every setting with the tags of the dashboard', async () => {
    tablesMock.on(GetStorageLensConfigurationCommand).resolves({
      storageLensConfiguration: { ...FULL_CONFIGURATION, storageLensArn: DASHBOARD_ARN },
    });
    tablesMock
      .on(ListTagsForResourceCommand, { resourceArn: DASHBOARD_ARN })
      .resolves({ tags: { team: 's3' } });

    const { body } = await callRoute(routes(), '/storage-lens-tables/tables');

    expect(body).toEqual({
      dashboard: {
        name: 'tables',
        arn: DASHBOARD_ARN,
        settings: FULL_SETTINGS,
        tags: { team: 's3' },
      },
    });
  });

  it('should keep the Regions of the scope on an update', async () => {
    tablesMock.on(GetStorageLensConfigurationCommand).resolves({
      storageLensConfiguration: {
        ...FULL_CONFIGURATION,
        include: { regions: ['us-east-1'], tableBuckets: [BUCKET_ARN] },
        storageLensArn: DASHBOARD_ARN,
      },
    });

    const { status } = await callRoute(routes(), '/storage-lens-tables/tables', 'PUT', {
      settings: { ...BASIC_SETTINGS, scope: { mode: 'exclude', tableBuckets: ['old'] } },
    });

    expect(status).toBe(204);
    expect(storedRequest()).toEqual({
      storageLensId: 'tables',
      storageLensConfiguration: {
        id: 'tables',
        isEnabled: true,
        advancedMetricsCategories: [],
        exclude: {
          tableBuckets: [`arn:aws:s3tables:us-east-1:${TEST_ACCOUNT_ID}:bucket/old`],
        },
      },
    });
  });

  it('should keep the Regions when the dashboard covers every table bucket', async () => {
    tablesMock.on(GetStorageLensConfigurationCommand).resolves({
      storageLensConfiguration: {
        ...FULL_CONFIGURATION,
        include: { regions: ['us-east-1'], tableBuckets: [BUCKET_ARN] },
      },
    });

    await callRoute(routes(), '/storage-lens-tables/tables', 'PUT', { settings: BASIC_SETTINGS });

    expect(storedRequest()?.storageLensConfiguration?.include).toEqual({ regions: ['us-east-1'] });
  });

  it('should keep a table bucket and an export bucket of another account', async () => {
    const foreignArn = 'arn:aws:s3tables:eu-west-1:111122223333:bucket/analytics';
    const stored: StorageLensConfiguration = {
      ...FULL_CONFIGURATION,
      include: { tableBuckets: [foreignArn] },
      dataExport: {
        ...FULL_CONFIGURATION.dataExport,
        s3BucketDestination: {
          format: 'Parquet',
          outputSchemaVersion: 'V_1',
          accountId: '111122223333',
          arn: 'arn:aws:s3:::report-bucket',
          prefix: 'lens',
          encryption: { sseAlgorithm: 'AES256' },
        },
      },
    };
    tablesMock
      .on(GetStorageLensConfigurationCommand)
      .resolves({ storageLensConfiguration: stored });

    await callRoute(routes(), '/storage-lens-tables/tables', 'PUT', {
      settings: {
        ...FULL_SETTINGS,
        scope: { mode: 'include', tableBuckets: ['analytics', 'new-bucket'] },
        metricsExport: { ...FULL_SETTINGS.metricsExport, prefix: 'other' },
      },
      loaded: FULL_SETTINGS,
    });

    expect(storedRequest()?.storageLensConfiguration).toMatchObject({
      include: {
        tableBuckets: [
          foreignArn,
          `arn:aws:s3tables:us-east-1:${TEST_ACCOUNT_ID}:bucket/new-bucket`,
        ],
      },
      dataExport: {
        s3BucketDestination: { accountId: '111122223333', prefix: 'other' },
        storageLensTableDestination: stored.dataExport?.storageLensTableDestination,
      },
    });
  });

  it('should refuse settings that were built from older ones', async () => {
    tablesMock
      .on(GetStorageLensConfigurationCommand)
      .resolves({ storageLensConfiguration: FULL_CONFIGURATION });

    const response = await callRoute(routes(), '/storage-lens-tables/tables', 'PUT', {
      settings: FULL_SETTINGS,
      loaded: BASIC_SETTINGS,
    });

    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'ChangedSinceOpened' } },
    });
    expect(storedRequest()).toBeUndefined();
  });

  it('should refuse a list of included table buckets without a bucket', async () => {
    const { status } = await callRoute(routes(), '/storage-lens-tables', 'POST', {
      name: 'empty',
      settings: { ...BASIC_SETTINGS, scope: { mode: 'include', tableBuckets: [] } },
    });

    expect(status).toBe(400);
    expect(storedRequest()).toBeUndefined();
  });

  it('should refuse an SSE-KMS export without a key', async () => {
    const { status } = await callRoute(routes(), '/storage-lens-tables', 'POST', {
      name: 'no-key',
      settings: { ...BASIC_SETTINGS, tableExport: { encryption: 'SSE-KMS' } },
    });

    expect(status).toBe(400);
  });

  it('should add and remove tags to match the given ones', async () => {
    tablesMock.on(ListTagsForResourceCommand).resolves({ tags: { old: '1', team: 's3' } });
    tablesMock.on(TagResourceCommand).resolves({});
    tablesMock.on(UntagResourceCommand).resolves({});

    const { status } = await callRoute(routes(), '/storage-lens-tables/tables/tags', 'PUT', {
      tags: { team: 'data' },
    });

    expect(status).toBe(204);
    expect(tablesMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
      resourceArn: DASHBOARD_ARN,
      tagKeys: ['old'],
    });
    expect(tablesMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      resourceArn: DASHBOARD_ARN,
      tags: { team: 'data' },
    });
  });
});
