import {
  GetStorageLensConfigurationCommand,
  GetStorageLensConfigurationTaggingCommand,
  ListStorageLensConfigurationsCommand,
  PutStorageLensConfigurationCommand,
  S3ControlClient,
  DeleteStorageLensConfigurationTaggingCommand,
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
  isCloudWatchPublished: false,
  metricsExport: null,
};
const ADVANCED_SETTINGS: DashboardSettings = {
  isEnabled: true,
  scope: { mode: 'include', buckets: ['demo-bucket'] },
  metricCategories: ['activity', 'costOptimization'],
  prefixAggregation: { delimiter: '/', maxDepth: 3, minStoragePercentage: 5 },
  isCloudWatchPublished: true,
  metricsExport: {
    format: 'Parquet',
    bucketName: 'report-bucket',
    prefix: 'lens',
    encryption: 'SSE-S3',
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
        DataExport: { StorageLensTableDestination: ENABLED },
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
        DataExport: { StorageLensTableDestination: ENABLED },
      },
    });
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
