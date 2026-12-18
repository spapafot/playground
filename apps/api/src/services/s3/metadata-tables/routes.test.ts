import {
  CreateBucketMetadataConfigurationCommand,
  GetBucketMetadataConfigurationCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { awsError, callRoute, createTestS3Context, withApiErrors } from '../s3-test-context.js';
import { createMetadataTablesRoutes } from './routes.js';

const PATH = '/buckets/b/metadata-configuration';

const s3 = mockClient(S3Client);
const routes = withApiErrors(createMetadataTablesRoutes(createTestS3Context()));

describe('S3 metadata table routes', () => {
  beforeEach(() => {
    s3.reset();
  });

  it('should answer null when the bucket has no metadata configuration', async () => {
    s3.on(GetBucketMetadataConfigurationCommand).rejects(
      awsError('MetadataConfigurationNotFound', 404),
    );

    const { body } = await callRoute(routes, PATH);

    expect(body).toEqual({ metadataConfiguration: { status: 'ok', value: null } });
  });

  it('should leave out a disabled inventory table', async () => {
    s3.on(GetBucketMetadataConfigurationCommand).resolves({
      GetBucketMetadataConfigurationResult: {
        MetadataConfigurationResult: {
          DestinationResult: { TableBucketArn: 'arn:bucket', TableNamespace: 'b_b' },
          JournalTableConfigurationResult: {
            TableStatus: 'ACTIVE',
            TableName: 'journal',
            TableArn: 'arn:journal',
            RecordExpiration: { Expiration: 'ENABLED', Days: 30 },
          },
          InventoryTableConfigurationResult: { ConfigurationState: 'DISABLED' },
        },
      },
    });

    const { body } = await callRoute(routes, PATH);

    expect(body).toEqual({
      metadataConfiguration: {
        status: 'ok',
        value: {
          tableBucketArn: 'arn:bucket',
          namespace: 'b_b',
          journalTable: {
            name: 'journal',
            arn: 'arn:journal',
            status: 'ACTIVE',
            errorMessage: null,
            recordExpirationDays: 30,
          },
          inventoryTable: null,
        },
      },
    });
  });

  it('should create both tables with their own encryption', async () => {
    const { status } = await callRoute(routes, PATH, 'POST', {
      journalTable: {
        recordExpirationDays: null,
        encryption: { type: 'aws:kms', kmsKeyArn: 'arn:key' },
      },
      inventoryTable: { enabled: true },
    });

    expect(status).toBe(201);
    const { input } = s3.commandCalls(CreateBucketMetadataConfigurationCommand)[0]!.args[0];
    expect(input.MetadataConfiguration).toEqual({
      JournalTableConfiguration: {
        RecordExpiration: { Expiration: 'DISABLED' },
        EncryptionConfiguration: { SseAlgorithm: 'aws:kms', KmsKeyArn: 'arn:key' },
      },
      InventoryTableConfiguration: {
        ConfigurationState: 'ENABLED',
        EncryptionConfiguration: undefined,
      },
    });
  });

  it('should refuse to expire journal records before seven days', async () => {
    const { status } = await callRoute(routes, `${PATH}/journal-table`, 'PUT', {
      recordExpirationDays: 3,
    });

    expect(status).toBe(400);
  });
});
