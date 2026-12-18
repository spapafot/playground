import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import {
  CreateTableBucketCommand,
  CreateTableCommand,
  GetTableBucketCommand,
  GetTableBucketEncryptionCommand,
  GetTableBucketMaintenanceConfigurationCommand,
  GetTableBucketPolicyCommand,
  GetTableBucketStorageClassCommand,
  GetTableCommand,
  GetTableEncryptionCommand,
  GetTableMaintenanceConfigurationCommand,
  GetTableMaintenanceJobStatusCommand,
  GetTablePolicyCommand,
  GetTableStorageClassCommand,
  ListTableBucketsCommand,
  ListTagsForResourceCommand,
  S3TablesClient,
  TagResourceCommand,
  UntagResourceCommand,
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
import { createTableBucketsRoutes } from './routes.js';
import { parseColumns } from './table-schema.js';

const tablesMock = mockClient(S3TablesClient);
const s3Mock = mockClient(S3Client);
const BUCKET_ARN = `arn:aws:s3tables:us-east-1:${TEST_ACCOUNT_ID}:bucket/demo`;
const TABLE_ARN = `${BUCKET_ARN}/table/1`;
const CREATED_AT = new Date('2026-12-01T10:00:00Z');

function routes() {
  return withApiErrors(createTableBucketsRoutes(createTestAreaContext()));
}

function metadataText(type: unknown) {
  return JSON.stringify({
    'current-schema-id': 1,
    schemas: [
      { 'schema-id': 0, fields: [] },
      { 'schema-id': 1, fields: [{ id: 1, name: 'id', required: true, type }] },
    ],
  });
}

describe('S3 table bucket routes', () => {
  beforeEach(() => {
    tablesMock.reset();
    s3Mock.reset();
    tablesMock
      .on(GetTableBucketCommand)
      .resolves({ name: 'demo', arn: BUCKET_ARN, createdAt: CREATED_AT });
    tablesMock
      .on(GetTableBucketEncryptionCommand)
      .resolves({ encryptionConfiguration: { sseAlgorithm: 'AES256' } });
    tablesMock
      .on(GetTableBucketStorageClassCommand)
      .resolves({ storageClassConfiguration: { storageClass: 'STANDARD' } });
    tablesMock.on(GetTableBucketMaintenanceConfigurationCommand).resolves({
      configuration: {
        icebergUnreferencedFileRemoval: {
          status: 'enabled',
          settings: { icebergUnreferencedFileRemoval: { unreferencedDays: 3, nonCurrentDays: 10 } },
        },
      },
    });
    tablesMock.on(GetTableBucketPolicyCommand).rejects(awsError('NotFoundException', 404));
    tablesMock.on(ListTagsForResourceCommand).resolves({ tags: { team: 's3', old: '1' } });
  });

  it('should describe a bucket that has no policy', async () => {
    const response = await callRoute(routes(), '/table-buckets/demo');

    expect(response).toEqual({
      status: 200,
      body: {
        bucket: {
          name: 'demo',
          arn: BUCKET_ARN,
          region: 'us-east-1',
          creationDate: CREATED_AT.toISOString(),
          isAwsManaged: false,
          encryption: { type: 'AES256', kmsKeyId: null },
          storageClass: 'STANDARD',
          fileRemoval: { isEnabled: true, unreferencedDays: 3, nonCurrentDays: 10 },
          policy: null,
          tags: { team: 's3', old: '1' },
        },
      },
    });
  });

  it('should mark the table buckets that AWS manages', async () => {
    tablesMock.on(ListTableBucketsCommand).resolves({
      tableBuckets: [
        {
          name: 'aws-s3',
          arn: `${BUCKET_ARN}-aws`,
          type: 'aws',
          createdAt: CREATED_AT,
          ownerAccountId: TEST_ACCOUNT_ID,
        },
        {
          name: 'demo',
          arn: BUCKET_ARN,
          type: 'customer',
          createdAt: CREATED_AT,
          ownerAccountId: TEST_ACCOUNT_ID,
        },
      ],
    });

    const response = await callRoute(routes(), '/table-buckets');

    expect(response.body).toMatchObject({
      buckets: [
        { name: 'aws-s3', isAwsManaged: true },
        { name: 'demo', isAwsManaged: false },
      ],
    });
  });

  it('should answer 404 for a bucket that does not exist', async () => {
    tablesMock.on(GetTableBucketCommand).rejects(awsError('NotFoundException', 404));

    expect((await callRoute(routes(), '/table-buckets/demo')).status).toBe(404);
  });

  it('should create a bucket with a KMS key and a storage class', async () => {
    tablesMock.on(CreateTableBucketCommand).resolves({ arn: BUCKET_ARN });

    const response = await callRoute(routes(), '/table-buckets', 'POST', {
      name: 'demo',
      encryption: { type: 'aws:kms', kmsKeyId: 'arn:key' },
      storageClass: 'INTELLIGENT_TIERING',
    });

    expect(response.status).toBe(201);
    expect(tablesMock.commandCalls(CreateTableBucketCommand)[0]?.args[0].input).toEqual({
      name: 'demo',
      encryptionConfiguration: { sseAlgorithm: 'aws:kms', kmsKeyArn: 'arn:key' },
      storageClassConfiguration: { storageClass: 'INTELLIGENT_TIERING' },
      tags: undefined,
    });
  });

  it('should remove the tags that are no longer there', async () => {
    tablesMock.on(UntagResourceCommand).resolves({});
    tablesMock.on(TagResourceCommand).resolves({});

    const response = await callRoute(routes(), '/table-buckets/demo/tags', 'PUT', {
      tags: { team: 's3' },
    });

    expect(response.status).toBe(204);
    expect(tablesMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
      resourceArn: BUCKET_ARN,
      tagKeys: ['old'],
    });
  });

  it('should leave the tags AWS reserves alone when the others change', async () => {
    tablesMock.on(ListTagsForResourceCommand).resolves({ tags: { team: 's3', 'aws:owner': 'x' } });
    tablesMock.on(UntagResourceCommand).resolves({});
    tablesMock.on(TagResourceCommand).resolves({});

    const response = await callRoute(routes(), '/table-buckets/demo/tags', 'PUT', {
      tags: { 'aws:owner': 'x', env: 'dev' },
    });

    expect(response.status).toBe(204);
    expect(tablesMock.commandCalls(UntagResourceCommand)[0]?.args[0].input.tagKeys).toEqual([
      'team',
    ]);
    expect(tablesMock.commandCalls(TagResourceCommand)[0]?.args[0].input.tags).toEqual({
      env: 'dev',
    });
  });

  it('should refuse a compaction file size outside the limits', async () => {
    const response = await callRoute(
      routes(),
      '/table-buckets/demo/tables/ns/t1/compaction',
      'PUT',
      { isEnabled: true, targetFileSizeMB: 3, strategy: 'auto' },
    );

    expect(response.status).toBe(400);
  });

  it('should create a table and read its columns from the metadata file', async () => {
    tablesMock.on(CreateTableCommand).resolves({ tableARN: TABLE_ARN });
    tablesMock.on(GetTableCommand).resolves({
      name: 't1',
      namespace: ['ns'],
      tableARN: TABLE_ARN,
      format: 'ICEBERG',
      metadataLocation: 's3://1--table-s3/metadata/0.json',
    });
    tablesMock.on(GetTableEncryptionCommand).resolves({});
    tablesMock.on(GetTableStorageClassCommand).resolves({});
    tablesMock.on(GetTableMaintenanceConfigurationCommand).resolves({});
    tablesMock
      .on(GetTableMaintenanceJobStatusCommand)
      .resolves({ status: { icebergCompaction: { status: 'Not_Yet_Run' } } });
    tablesMock.on(GetTablePolicyCommand).rejects(awsError('NotFoundException', 404));
    s3Mock.on(GetObjectCommand).resolves({
      Body: { transformToString: () => Promise.resolve(metadataText('int')) } as never,
    });

    const response = await callRoute(routes(), '/table-buckets/demo/tables', 'POST', {
      name: 't1',
      namespace: 'ns',
      columns: [{ name: 'id', type: 'int', isRequired: true }],
    });

    expect(response).toMatchObject({
      status: 201,
      body: {
        table: {
          namespace: 'ns',
          columns: [{ name: 'id', type: 'int', isRequired: true }],
          jobs: { compaction: { status: 'Not_Yet_Run' }, snapshots: null },
        },
      },
    });
    expect(tablesMock.commandCalls(CreateTableCommand)[0]?.args[0].input).toMatchObject({
      tableBucketARN: BUCKET_ARN,
      metadata: { iceberg: { schema: { fields: [{ name: 'id', type: 'int', required: true }] } } },
    });
    expect(s3Mock.commandCalls(GetObjectCommand)[0]?.args[0].input).toEqual({
      Bucket: '1--table-s3',
      Key: 'metadata/0.json',
    });
  });
});

describe('parseColumns', () => {
  it('should show a nested type as JSON', () => {
    const type = { type: 'list', element: 'string' };

    expect(parseColumns(metadataText(type))).toEqual([
      { name: 'id', type: JSON.stringify(type), isRequired: true },
    ]);
  });

  it('should return nothing for a file that is not Iceberg metadata', () => {
    expect(parseColumns('{}')).toBeNull();
  });
});
