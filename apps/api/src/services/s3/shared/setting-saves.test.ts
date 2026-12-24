import {
  GetBucketEncryptionCommand,
  PutBucketEncryptionCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  DeleteAccessPointScopeCommand,
  GetAccessPointScopeCommand,
  PutAccessPointScopeCommand,
  S3ControlClient,
} from '@aws-sdk/client-s3-control';
import {
  GetTableBucketEncryptionCommand,
  GetTableBucketLoggingCommand,
  GetTableBucketMaintenanceConfigurationCommand,
  GetTableMaintenanceConfigurationCommand,
  PutTableBucketEncryptionCommand,
  PutTableBucketLoggingCommand,
  PutTableBucketMaintenanceConfigurationCommand,
  PutTableMaintenanceConfigurationCommand,
  S3TablesClient,
} from '@aws-sdk/client-s3tables';
import {
  GetVectorBucketLoggingCommand,
  PutVectorBucketLoggingCommand,
  S3VectorsClient,
} from '@aws-sdk/client-s3vectors';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createAccessPointsRoutes } from '../access-points/routes.js';
import { createDirectoryBucketsRoutes } from '../directory-buckets/routes.js';
import { createTableBucketsRoutes } from '../table-buckets/routes.js';
import { createVectorBucketsRoutes } from '../vector-buckets/routes.js';
import { callRoute, createTestAreaContext, withApiErrors } from './area-test-context.js';
import type { S3AreaRoutes } from './s3-area-context.js';

const s3Mock = mockClient(S3Client);
const controlMock = mockClient(S3ControlClient);
const tablesMock = mockClient(S3TablesClient);
const vectorsMock = mockClient(S3VectorsClient);

const LOGGING = { targetBucket: 'logs', targetPrefix: 'a/', partitionDateSource: 'EventTime' };
const SDK_LOGGING = {
  loggingEnabled: {
    targetBucket: 'logs',
    targetPrefix: 'a/',
    targetObjectKeyFormat: { partitionedPrefix: { partitionDateSource: 'EventTime' } },
  },
} as const;
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/11111111-1111-1111-1111-111111111111';
const TABLE_PATH = '/table-buckets/demo/tables/sales/orders';

interface SettingSave {
  setting: string;
  createRoutes: S3AreaRoutes;
  path: string;
  /** What is stored now, in the shape of the SDK and in the one of the GET route. */
  store: () => void;
  stored: object;
  /** What the page was opened with before the change made elsewhere. */
  older: object | null;
  edited: object;
  putCount: () => number;
}

const SAVES: SettingSave[] = [
  {
    setting: 'the encryption of a directory bucket',
    createRoutes: createDirectoryBucketsRoutes,
    path: '/directory-buckets/demo--use1-az4--x-s3/encryption',
    store: () =>
      s3Mock.on(GetBucketEncryptionCommand).resolves({
        ServerSideEncryptionConfiguration: {
          Rules: [
            {
              ApplyServerSideEncryptionByDefault: {
                SSEAlgorithm: 'aws:kms',
                KMSMasterKeyID: KEY_ARN,
              },
            },
          ],
        },
      }),
    stored: { type: 'aws:kms', kmsKeyId: KEY_ARN },
    older: { type: 'AES256', kmsKeyId: null },
    edited: { type: 'AES256' },
    putCount: () => s3Mock.commandCalls(PutBucketEncryptionCommand).length,
  },
  {
    setting: 'the encryption of a table bucket',
    createRoutes: createTableBucketsRoutes,
    path: '/table-buckets/demo/encryption',
    store: () =>
      tablesMock.on(GetTableBucketEncryptionCommand).resolves({
        encryptionConfiguration: { sseAlgorithm: 'aws:kms', kmsKeyArn: KEY_ARN },
      }),
    stored: { type: 'aws:kms', kmsKeyId: KEY_ARN },
    older: { type: 'AES256', kmsKeyId: null },
    edited: { type: 'AES256' },
    putCount: () => tablesMock.commandCalls(PutTableBucketEncryptionCommand).length,
  },
  {
    setting: 'the file removal of a table bucket',
    createRoutes: createTableBucketsRoutes,
    path: '/table-buckets/demo/file-removal',
    store: () =>
      tablesMock.on(GetTableBucketMaintenanceConfigurationCommand).resolves({
        configuration: {
          icebergUnreferencedFileRemoval: {
            status: 'enabled',
            settings: {
              icebergUnreferencedFileRemoval: { unreferencedDays: 3, nonCurrentDays: 10 },
            },
          },
        },
      }),
    stored: { isEnabled: true, unreferencedDays: 3, nonCurrentDays: 10 },
    older: { isEnabled: false, unreferencedDays: 3, nonCurrentDays: 10 },
    edited: { isEnabled: false, unreferencedDays: 5, nonCurrentDays: 10 },
    putCount: () => tablesMock.commandCalls(PutTableBucketMaintenanceConfigurationCommand).length,
  },
  {
    setting: 'the compaction of a table',
    createRoutes: createTableBucketsRoutes,
    path: `${TABLE_PATH}/compaction`,
    store: () =>
      tablesMock.on(GetTableMaintenanceConfigurationCommand).resolves({
        configuration: {
          icebergCompaction: {
            status: 'enabled',
            settings: { icebergCompaction: { targetFileSizeMB: 128, strategy: 'sort' } },
          },
        },
      }),
    stored: { isEnabled: true, targetFileSizeMB: 128, strategy: 'sort' },
    older: { isEnabled: true, targetFileSizeMB: 512, strategy: 'auto' },
    edited: { isEnabled: false, targetFileSizeMB: 512, strategy: 'auto' },
    putCount: () => tablesMock.commandCalls(PutTableMaintenanceConfigurationCommand).length,
  },
  {
    setting: 'the snapshot management of a table',
    createRoutes: createTableBucketsRoutes,
    path: `${TABLE_PATH}/snapshots`,
    store: () =>
      tablesMock.on(GetTableMaintenanceConfigurationCommand).resolves({
        configuration: {
          icebergSnapshotManagement: {
            status: 'enabled',
            settings: {
              icebergSnapshotManagement: { minSnapshotsToKeep: 9, maxSnapshotAgeHours: 48 },
            },
          },
        },
      }),
    stored: { isEnabled: true, minSnapshotsToKeep: 9, maxSnapshotAgeHours: 48 },
    older: { isEnabled: true, minSnapshotsToKeep: 1, maxSnapshotAgeHours: 48 },
    edited: { isEnabled: true, minSnapshotsToKeep: 1, maxSnapshotAgeHours: 24 },
    putCount: () => tablesMock.commandCalls(PutTableMaintenanceConfigurationCommand).length,
  },
  {
    setting: 'the logging of a table bucket',
    createRoutes: createTableBucketsRoutes,
    path: '/table-buckets/demo/logging',
    store: () =>
      tablesMock
        .on(GetTableBucketLoggingCommand)
        .resolves({ tableBucketLoggingStatus: SDK_LOGGING }),
    stored: LOGGING,
    older: null,
    edited: { logging: { ...LOGGING, targetPrefix: 'b/' } },
    putCount: () => tablesMock.commandCalls(PutTableBucketLoggingCommand).length,
  },
  {
    setting: 'the logging of a vector bucket',
    createRoutes: createVectorBucketsRoutes,
    path: '/vector-buckets/demo/logging',
    store: () =>
      vectorsMock
        .on(GetVectorBucketLoggingCommand)
        .resolves({ vectorBucketLoggingStatus: SDK_LOGGING }),
    stored: LOGGING,
    older: null,
    edited: { logging: null },
    putCount: () => vectorsMock.commandCalls(PutVectorBucketLoggingCommand).length,
  },
  {
    setting: 'the scope of an access point',
    createRoutes: createAccessPointsRoutes,
    path: '/access-points/demo--use1-az4--xa-s3/scope',
    store: () =>
      controlMock
        .on(GetAccessPointScopeCommand)
        .resolves({ Scope: { Prefixes: ['a/*'], Permissions: ['GetObject'] } }),
    stored: { prefixes: ['a/*'], permissions: ['GetObject'] },
    older: { prefixes: ['a/*'], permissions: [] },
    edited: { prefixes: [], permissions: [] },
    putCount: () =>
      controlMock.commandCalls(PutAccessPointScopeCommand).length +
      controlMock.commandCalls(DeleteAccessPointScopeCommand).length,
  },
];

describe.each(SAVES)(
  'Saving $setting',
  ({ createRoutes, path, store, stored, older, edited, putCount }) => {
    function save(body: object) {
      return callRoute(withApiErrors(createRoutes(createTestAreaContext())), path, 'PUT', body);
    }

    beforeEach(() => {
      s3Mock.reset();
      s3Mock.onAnyCommand().resolves({});
      controlMock.reset();
      controlMock.onAnyCommand().resolves({});
      tablesMock.reset();
      tablesMock.onAnyCommand().resolves({});
      vectorsMock.reset();
      vectorsMock.onAnyCommand().resolves({});
      store();
    });

    it('should refuse settings that were built from older ones', async () => {
      const response = await save({ ...edited, loaded: older });

      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      expect(putCount()).toBe(0);
    });

    it.each([
      ['the stored settings', { loaded: stored }],
      ['no older settings', {}],
    ])('should store the settings of a request with %s', async (_label, loaded) => {
      const response = await save({ ...edited, ...loaded });

      expect(response.status).toBe(204);
      expect(putCount()).toBe(1);
    });
  },
);

describe('Saving the encryption of a directory bucket', () => {
  it('should keep the encryption types that are blocked', async () => {
    s3Mock.reset();
    s3Mock.on(GetBucketEncryptionCommand).resolves({
      ServerSideEncryptionConfiguration: {
        Rules: [
          {
            ApplyServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' },
            BucketKeyEnabled: true,
            BlockedEncryptionTypes: { EncryptionType: ['SSE-C'] },
          },
        ],
      },
    });
    s3Mock.on(PutBucketEncryptionCommand).resolves({});

    await callRoute(
      withApiErrors(createDirectoryBucketsRoutes(createTestAreaContext())),
      '/directory-buckets/demo--use1-az4--x-s3/encryption',
      'PUT',
      { type: 'aws:kms', kmsKeyId: KEY_ARN, loaded: { type: 'AES256', kmsKeyId: null } },
    );

    expect(
      s3Mock.commandCalls(PutBucketEncryptionCommand)[0]?.args[0].input
        .ServerSideEncryptionConfiguration?.Rules,
    ).toEqual([
      {
        ApplyServerSideEncryptionByDefault: { SSEAlgorithm: 'aws:kms', KMSMasterKeyID: KEY_ARN },
        BucketKeyEnabled: true,
        BlockedEncryptionTypes: { EncryptionType: ['SSE-C'] },
      },
    ]);
  });
});
