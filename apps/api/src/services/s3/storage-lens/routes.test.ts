import {
  GetStorageLensConfigurationCommand,
  GetStorageLensConfigurationTaggingCommand,
  ListStorageLensConfigurationsCommand,
  PutStorageLensConfigurationCommand,
  S3ControlClient,
  DeleteStorageLensConfigurationTaggingCommand,
  type StorageLensConfiguration,
} from '@aws-sdk/client-s3-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  awsError,
  callRoute,
  createTestAreaContext,
  TEST_ACCOUNT_ID,
  withApiErrors,
} from '../shared/area-test-context.js';
import type { DashboardSettings } from './dashboard-settings.js';
import { createStorageLensRoutes } from './routes.js';

const controlMock = mockClient(S3ControlClient);
const ENABLED = { IsEnabled: true };
const FREE_SETTINGS: DashboardSettings = {
  isEnabled: true,
  scope: { mode: 'all', buckets: [] },
  metricCategories: [],
  prefixAggregation: null,
  storageLensGroups: null,
  isCloudWatchPublished: false,
  metricsExport: null,
  tableExport: null,
  expandedPrefixesExport: null,
};
const ADVANCED_SETTINGS: DashboardSettings = {
  isEnabled: true,
  scope: { mode: 'include', buckets: ['demo-bucket'] },
  metricCategories: ['activity', 'costOptimization'],
  prefixAggregation: { delimiter: '/', maxDepth: 3, minStoragePercentage: 5 },
  storageLensGroups: null,
  isCloudWatchPublished: true,
  metricsExport: {
    format: 'Parquet',
    bucketName: 'report-bucket',
    prefix: 'lens',
    encryption: 'SSE-S3',
  },
  tableExport: null,
  expandedPrefixesExport: null,
};
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/report';
const GROUP_ARN = `arn:aws:s3:us-east-1:${TEST_ACCOUNT_ID}:storage-lens-group/finance`;
const REPORT_SETTINGS: DashboardSettings = {
  ...FREE_SETTINGS,
  storageLensGroups: { mode: 'include', names: ['finance'] },
  tableExport: { encryption: 'SSE-KMS', kmsKeyArn: KEY_ARN },
  expandedPrefixesExport: {
    bucket: { format: 'CSV', bucketName: 'report-bucket', encryption: 'none' },
    table: { encryption: 'SSE-S3' },
  },
};

function routes() {
  return withApiErrors(createStorageLensRoutes(createTestAreaContext()));
}

function storedConfiguration() {
  return controlMock.commandCalls(PutStorageLensConfigurationCommand)[0]?.args[0].input;
}

describe('Storage Lens routes', () => {
  beforeEach(() => {
    controlMock.reset();
    controlMock.on(PutStorageLensConfigurationCommand).resolves({});
    controlMock.on(GetStorageLensConfigurationTaggingCommand).resolves({ Tags: [] });
    controlMock
      .on(GetStorageLensConfigurationCommand)
      .rejects(awsError('NoSuchConfiguration', 404));
  });

  it('should list dashboards of every page', async () => {
    controlMock
      .on(ListStorageLensConfigurationsCommand)
      .resolvesOnce({
        NextToken: 'next',
        StorageLensConfigurationList: [
          { Id: 'a', StorageLensArn: 'arn:a', HomeRegion: 'us-east-1', IsEnabled: true },
        ],
      })
      .resolvesOnce({
        StorageLensConfigurationList: [
          { Id: 'b', StorageLensArn: 'arn:b', HomeRegion: 'us-east-1' },
        ],
      });

    const { body } = await callRoute(routes(), '/storage-lens');

    expect(body).toEqual({
      dashboards: [
        { name: 'a', arn: 'arn:a', homeRegion: 'us-east-1', isEnabled: true },
        { name: 'b', arn: 'arn:b', homeRegion: 'us-east-1', isEnabled: false },
      ],
    });
  });

  it('should turn advanced metrics on for the account and the buckets', async () => {
    const { status } = await callRoute(routes(), '/storage-lens', 'POST', {
      name: 'advanced',
      settings: ADVANCED_SETTINGS,
      tags: { team: 's3' },
    });

    expect(status).toBe(201);
    expect(storedConfiguration()).toEqual({
      AccountId: TEST_ACCOUNT_ID,
      ConfigId: 'advanced',
      Tags: [{ Key: 'team', Value: 's3' }],
      StorageLensConfiguration: {
        Id: 'advanced',
        IsEnabled: true,
        Include: { Buckets: ['arn:aws:s3:::demo-bucket'] },
        AccountLevel: {
          ActivityMetrics: ENABLED,
          AdvancedCostOptimizationMetrics: ENABLED,
          BucketLevel: {
            ActivityMetrics: ENABLED,
            AdvancedCostOptimizationMetrics: ENABLED,
            PrefixLevel: {
              StorageMetrics: {
                IsEnabled: true,
                SelectionCriteria: { Delimiter: '/', MaxDepth: 3, MinStorageBytesPercentage: 5 },
              },
            },
          },
        },
        DataExport: {
          CloudWatchMetrics: ENABLED,
          S3BucketDestination: {
            Format: 'Parquet',
            OutputSchemaVersion: 'V_1',
            AccountId: TEST_ACCOUNT_ID,
            Arn: 'arn:aws:s3:::report-bucket',
            Prefix: 'lens',
            Encryption: { SSES3: {} },
          },
        },
      },
    });
  });

  it('should refuse a name that is taken instead of replacing the dashboard', async () => {
    controlMock.on(GetStorageLensConfigurationCommand).resolves({
      StorageLensConfiguration: {
        Id: 'taken',
        IsEnabled: true,
        AccountLevel: { BucketLevel: {} },
      },
    });

    const { status } = await callRoute(routes(), '/storage-lens', 'POST', {
      name: 'taken',
      settings: FREE_SETTINGS,
    });

    expect(status).toBe(409);
    expect(storedConfiguration()).toBeUndefined();
  });

  it('should keep the tags and the parts the form does not know on an update', async () => {
    controlMock.on(GetStorageLensConfigurationCommand).resolves({
      StorageLensConfiguration: {
        Id: 'kept',
        IsEnabled: true,
        AccountLevel: { ActivityMetrics: ENABLED, BucketLevel: { ActivityMetrics: ENABLED } },
        Include: { Regions: ['us-east-1'], Buckets: ['arn:aws:s3:::old'] },
        PrefixDelimiter: '#',
      },
    });
    controlMock
      .on(GetStorageLensConfigurationTaggingCommand)
      .resolves({ Tags: [{ Key: 'team', Value: 's3' }] });

    const { status } = await callRoute(routes(), '/storage-lens/kept', 'PUT', {
      settings: { ...FREE_SETTINGS, isEnabled: false },
    });

    expect(status).toBe(204);
    expect(storedConfiguration()).toEqual({
      AccountId: TEST_ACCOUNT_ID,
      ConfigId: 'kept',
      Tags: [{ Key: 'team', Value: 's3' }],
      StorageLensConfiguration: {
        Id: 'kept',
        IsEnabled: false,
        AccountLevel: { BucketLevel: {} },
        Include: { Regions: ['us-east-1'] },
        PrefixDelimiter: '#',
        DataExport: {},
      },
    });
  });

  describe('with parts that the settings do not show', () => {
    const FOREIGN_GROUP_ARN = 'arn:aws:s3:eu-west-1:111122223333:storage-lens-group/finance';
    const STORED: StorageLensConfiguration = {
      Id: 'costs',
      IsEnabled: true,
      AccountLevel: {
        StorageLensGroupLevel: { SelectionCriteria: { Include: [FOREIGN_GROUP_ARN] } },
        BucketLevel: {
          PrefixLevel: { StorageMetrics: { IsEnabled: false, SelectionCriteria: { MaxDepth: 3 } } },
        },
      },
      DataExport: {
        CloudWatchMetrics: { IsEnabled: false },
        S3BucketDestination: {
          Format: 'CSV',
          OutputSchemaVersion: 'V_1',
          AccountId: '111122223333',
          Arn: 'arn:aws:s3:::report-bucket',
        },
        StorageLensTableDestination: { IsEnabled: false, Encryption: { SSES3: {} } },
      },
    };
    const LOADED: DashboardSettings = {
      ...FREE_SETTINGS,
      storageLensGroups: { mode: 'include', names: ['finance'] },
      metricsExport: { format: 'CSV', bucketName: 'report-bucket', encryption: 'none' },
    };

    beforeEach(() => {
      controlMock
        .on(GetStorageLensConfigurationCommand)
        .resolves({ StorageLensConfiguration: STORED });
    });

    it('should keep every stored part when only the status changes', async () => {
      const response = await callRoute(routes(), '/storage-lens/costs', 'PUT', {
        settings: { ...LOADED, isEnabled: false },
        loaded: LOADED,
      });

      expect(response.status).toBe(204);
      expect(storedConfiguration()?.StorageLensConfiguration).toEqual({
        ...STORED,
        IsEnabled: false,
      });
    });

    it('should keep the ARN of a stored group and the account of the bucket', async () => {
      await callRoute(routes(), '/storage-lens/costs', 'PUT', {
        settings: {
          ...LOADED,
          storageLensGroups: { mode: 'include', names: ['finance', 'new'] },
          metricsExport: { ...LOADED.metricsExport, prefix: 'lens' },
        },
        loaded: LOADED,
      });

      expect(storedConfiguration()?.StorageLensConfiguration).toMatchObject({
        AccountLevel: {
          StorageLensGroupLevel: {
            SelectionCriteria: {
              Include: [
                FOREIGN_GROUP_ARN,
                `arn:aws:s3:us-east-1:${TEST_ACCOUNT_ID}:storage-lens-group/new`,
              ],
            },
          },
        },
        DataExport: { S3BucketDestination: { AccountId: '111122223333', Prefix: 'lens' } },
      });
    });

    it('should name the own account for another destination bucket', async () => {
      await callRoute(routes(), '/storage-lens/costs', 'PUT', {
        settings: { ...LOADED, metricsExport: { ...LOADED.metricsExport, bucketName: 'mine' } },
        loaded: LOADED,
      });

      expect(
        storedConfiguration()?.StorageLensConfiguration?.DataExport?.S3BucketDestination,
      ).toMatchObject({ AccountId: TEST_ACCOUNT_ID, Arn: 'arn:aws:s3:::mine' });
    });

    it('should refuse settings that were built from older ones', async () => {
      const response = await callRoute(routes(), '/storage-lens/costs', 'PUT', {
        settings: { ...LOADED, isEnabled: false },
        loaded: FREE_SETTINGS,
      });

      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      expect(storedConfiguration()).toBeUndefined();
    });
  });

  it('should send the table destinations, the expanded prefixes report and the groups', async () => {
    const { status } = await callRoute(routes(), '/storage-lens', 'POST', {
      name: 'reports',
      settings: REPORT_SETTINGS,
    });

    expect(status).toBe(201);
    expect(storedConfiguration()?.StorageLensConfiguration).toEqual({
      Id: 'reports',
      IsEnabled: true,
      AccountLevel: {
        StorageLensGroupLevel: { SelectionCriteria: { Include: [GROUP_ARN] } },
        BucketLevel: {},
      },
      DataExport: {
        StorageLensTableDestination: {
          IsEnabled: true,
          Encryption: { SSEKMS: { KeyId: KEY_ARN } },
        },
      },
      ExpandedPrefixesDataExport: {
        S3BucketDestination: {
          Format: 'CSV',
          OutputSchemaVersion: 'V_1',
          AccountId: TEST_ACCOUNT_ID,
          Arn: 'arn:aws:s3:::report-bucket',
        },
        StorageLensTableDestination: { IsEnabled: true, Encryption: { SSES3: {} } },
      },
    });
  });

  it('should read the table destinations, the expanded prefixes report and the groups', async () => {
    controlMock.on(GetStorageLensConfigurationCommand).resolves({
      StorageLensConfiguration: {
        Id: 'reports',
        IsEnabled: true,
        AccountLevel: {
          StorageLensGroupLevel: { SelectionCriteria: { Include: [GROUP_ARN] } },
          BucketLevel: {},
        },
        DataExport: {
          StorageLensTableDestination: {
            IsEnabled: true,
            Encryption: { SSEKMS: { KeyId: KEY_ARN } },
          },
        },
        ExpandedPrefixesDataExport: {
          S3BucketDestination: {
            Format: 'CSV',
            OutputSchemaVersion: 'V_1',
            AccountId: TEST_ACCOUNT_ID,
            Arn: 'arn:aws:s3:::report-bucket',
          },
          StorageLensTableDestination: { IsEnabled: true, Encryption: { SSES3: {} } },
        },
      },
    });

    const { body } = await callRoute(routes(), '/storage-lens/reports');

    expect(body).toMatchObject({ dashboard: { settings: REPORT_SETTINGS } });
  });

  it('should read a dashboard that aggregates every Storage Lens group', async () => {
    controlMock.on(GetStorageLensConfigurationCommand).resolves({
      StorageLensConfiguration: {
        Id: 'groups',
        IsEnabled: true,
        AccountLevel: { StorageLensGroupLevel: {}, BucketLevel: {} },
      },
    });

    const { body } = await callRoute(routes(), '/storage-lens/groups');

    expect(body).toMatchObject({
      dashboard: { settings: { storageLensGroups: { mode: 'all', names: [] } } },
    });
  });

  it('should refuse an expanded prefixes report without a destination', async () => {
    const { status } = await callRoute(routes(), '/storage-lens', 'POST', {
      name: 'no-destination',
      settings: { ...FREE_SETTINGS, expandedPrefixesExport: { bucket: null, table: null } },
    });

    expect(status).toBe(400);
  });

  it('should refuse an SSE-KMS export without a key', async () => {
    const { status } = await callRoute(routes(), '/storage-lens', 'POST', {
      name: 'no-key',
      settings: {
        ...FREE_SETTINGS,
        metricsExport: { format: 'CSV', bucketName: 'report-bucket', encryption: 'SSE-KMS' },
      },
    });

    expect(status).toBe(400);
  });

  it('should delete the tag set when no tag is left', async () => {
    controlMock.on(DeleteStorageLensConfigurationTaggingCommand).resolves({});

    const { status } = await callRoute(routes(), '/storage-lens/a/tags', 'PUT', { tags: {} });

    expect(status).toBe(204);
    expect(controlMock.commandCalls(DeleteStorageLensConfigurationTaggingCommand)).toHaveLength(1);
  });
});
