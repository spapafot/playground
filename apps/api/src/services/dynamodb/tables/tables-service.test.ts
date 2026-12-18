import {
  DescribeTableCommand,
  DynamoDBClient,
  ListTablesCommand,
  ListTagsOfResourceCommand,
  ResourceNotFoundException,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { GLOBAL_INDEX, onDemandTable, TABLE_ARN } from '../dynamodb-test-fixtures.js';
import {
  buildTableUpdate,
  createTablesService,
  diffTags,
  toTableDetail,
  toTableSummary,
} from './tables-service.js';

const dynamodbMock = mockClient(DynamoDBClient);
const service = createTablesService({
  dynamodb: () => new DynamoDBClient({ region: 'us-east-1' }),
});

describe('toTableSummary', () => {
  it('should describe an on-demand table with its key types', () => {
    // Act
    const summary = toTableSummary(onDemandTable(), { team: 'core' });

    // Assert
    expect(summary).toEqual({
      name: 'orders',
      arn: TABLE_ARN,
      status: 'ACTIVE',
      partitionKey: { name: 'pk', type: 'S' },
      sortKey: { name: 'sk', type: 'N' },
      indexCount: 0,
      deletionProtection: false,
      billingMode: 'PAY_PER_REQUEST',
      readCapacity: null,
      writeCapacity: null,
      sizeBytes: 403,
      itemCount: 1,
      tableClass: 'STANDARD',
      createdAt: '2026-11-14T08:00:00.000Z',
      tags: { team: 'core' },
    });
  });

  it('should treat a table without a billing mode summary as provisioned', () => {
    // Act
    const summary = toTableSummary(
      onDemandTable({
        BillingModeSummary: undefined,
        ProvisionedThroughput: { ReadCapacityUnits: 5, WriteCapacityUnits: 6 },
        TableClassSummary: { TableClass: 'STANDARD_INFREQUENT_ACCESS' },
        KeySchema: [{ AttributeName: 'pk', KeyType: 'HASH' }],
      }),
      {},
    );

    // Assert
    expect(summary).toMatchObject({
      billingMode: 'PROVISIONED',
      readCapacity: 5,
      writeCapacity: 6,
      tableClass: 'STANDARD_INFREQUENT_ACCESS',
      sortKey: null,
    });
  });
});

describe('toTableDetail', () => {
  it('should list global and local indexes with their keys and projections', () => {
    // Arrange
    const description = onDemandTable({
      GlobalSecondaryIndexes: [GLOBAL_INDEX],
      LocalSecondaryIndexes: [
        {
          IndexName: 'by-sk',
          KeySchema: [
            { AttributeName: 'pk', KeyType: 'HASH' },
            { AttributeName: 'sk', KeyType: 'RANGE' },
          ],
          Projection: { ProjectionType: 'KEYS_ONLY' },
        },
      ],
    });

    // Act
    const detail = toTableDetail(description, undefined, {});

    // Assert
    expect(detail.indexCount).toBe(2);
    expect(detail.indexes).toEqual([
      {
        name: 'by-gpk',
        kind: 'GSI',
        status: 'ACTIVE',
        partitionKey: { name: 'gpk', type: 'B' },
        sortKey: null,
        projectionType: 'INCLUDE',
        nonKeyAttributes: ['a', 'b'],
        readCapacity: null,
        writeCapacity: null,
        sizeBytes: 10,
        itemCount: 2,
      },
      {
        name: 'by-sk',
        kind: 'LSI',
        status: null,
        partitionKey: { name: 'pk', type: 'S' },
        sortKey: { name: 'sk', type: 'N' },
        projectionType: 'KEYS_ONLY',
        nonKeyAttributes: [],
        readCapacity: null,
        writeCapacity: null,
        sizeBytes: 0,
        itemCount: 0,
      },
    ]);
  });

  it('should report TTL, KMS encryption and the stream', () => {
    // Arrange
    const description = onDemandTable({
      SSEDescription: { Status: 'ENABLED', SSEType: 'KMS', KMSMasterKeyArn: 'arn:aws:kms:key/1' },
      StreamSpecification: { StreamEnabled: true, StreamViewType: 'NEW_IMAGE' },
    });

    // Act
    const detail = toTableDetail(
      description,
      { TimeToLiveStatus: 'ENABLED', AttributeName: 'expiresAt' },
      {},
    );

    // Assert
    expect(detail.ttl).toEqual({ status: 'ENABLED', attributeName: 'expiresAt' });
    expect(detail.encryption).toEqual({ type: 'KMS', kmsKeyArn: 'arn:aws:kms:key/1' });
    expect(detail.stream).toEqual({ enabled: true, viewType: 'NEW_IMAGE' });
  });

  it('should default to the AWS-owned key and TTL off', () => {
    // Act
    const detail = toTableDetail(onDemandTable(), { TimeToLiveStatus: 'DISABLED' }, {});

    // Assert
    expect(detail.ttl).toEqual({ status: 'DISABLED', attributeName: null });
    expect(detail.encryption).toEqual({ type: 'AWS_OWNED', kmsKeyArn: null });
    expect(detail.stream).toEqual({ enabled: false, viewType: null });
  });
});

describe('diffTags', () => {
  it('should set new and changed tags and remove missing keys', () => {
    // Act
    const diff = diffTags(
      { keep: '1', change: 'old', drop: 'x' },
      { keep: '1', change: 'new', add: '' },
    );

    // Assert
    expect(diff).toEqual({
      tagsToSet: [
        { Key: 'change', Value: 'new' },
        { Key: 'add', Value: '' },
      ],
      keysToRemove: ['drop'],
    });
  });
});

describe('buildTableUpdate', () => {
  it('should return null when nothing would change, which DynamoDB would reject', () => {
    // Arrange
    const description = onDemandTable({
      BillingModeSummary: { BillingMode: 'PROVISIONED' },
      ProvisionedThroughput: { ReadCapacityUnits: 5, WriteCapacityUnits: 5 },
    });

    // Act
    const update = buildTableUpdate(description, {
      billingMode: 'PROVISIONED',
      readCapacity: 5,
      writeCapacity: 5,
      deletionProtection: false,
    });

    // Assert
    expect(update).toBeNull();
  });

  it('should give global indexes the same capacity when the table switches to provisioned', () => {
    // Arrange
    const description = onDemandTable({ GlobalSecondaryIndexes: [GLOBAL_INDEX] });

    // Act
    const update = buildTableUpdate(description, {
      billingMode: 'PROVISIONED',
      readCapacity: 2,
      writeCapacity: 3,
    });

    // Assert
    const throughput = { ReadCapacityUnits: 2, WriteCapacityUnits: 3 };
    expect(update).toEqual({
      BillingMode: 'PROVISIONED',
      ProvisionedThroughput: throughput,
      GlobalSecondaryIndexUpdates: [
        { Update: { IndexName: 'by-gpk', ProvisionedThroughput: throughput } },
      ],
    });
  });

  it('should switch to on-demand without throughput and toggle deletion protection', () => {
    // Arrange
    const description = onDemandTable({ BillingModeSummary: { BillingMode: 'PROVISIONED' } });

    // Act
    const update = buildTableUpdate(description, {
      billingMode: 'PAY_PER_REQUEST',
      deletionProtection: true,
    });

    // Assert
    expect(update).toEqual({ BillingMode: 'PAY_PER_REQUEST', DeletionProtectionEnabled: true });
  });

  it('should send only the throughput when a provisioned table changes capacity', () => {
    // Arrange
    const description = onDemandTable({
      BillingModeSummary: undefined,
      ProvisionedThroughput: { ReadCapacityUnits: 5, WriteCapacityUnits: 5 },
    });

    // Act
    const update = buildTableUpdate(description, { readCapacity: 8 });

    // Assert
    expect(update).toEqual({
      ProvisionedThroughput: { ReadCapacityUnits: 8, WriteCapacityUnits: 5 },
    });
  });
});

describe('Tables service', () => {
  beforeEach(() => {
    dynamodbMock.reset();
  });

  it('should list tables sorted by name and skip one deleted while listing', async () => {
    // Arrange
    dynamodbMock.on(ListTablesCommand).resolves({ TableNames: ['zeta', 'gone', 'alpha'] });
    dynamodbMock
      .on(DescribeTableCommand, { TableName: 'zeta' })
      .resolves({ Table: onDemandTable({ TableName: 'zeta' }) })
      .on(DescribeTableCommand, { TableName: 'alpha' })
      .resolves({ Table: onDemandTable({ TableName: 'alpha' }) })
      .on(DescribeTableCommand, { TableName: 'gone' })
      .rejects(
        new ResourceNotFoundException({ message: 'Requested resource not found', $metadata: {} }),
      );
    dynamodbMock.on(ListTagsOfResourceCommand).resolves({ Tags: [{ Key: 'env', Value: 'dev' }] });

    // Act
    const tables = await service.listTables();

    // Assert
    expect(tables.map((table) => table.name)).toEqual(['alpha', 'zeta']);
    expect(tables[0]?.tags).toEqual({ env: 'dev' });
  });

  it('should only untag removed keys and tag changed ones, then wait until they are visible', async () => {
    // Arrange
    dynamodbMock.on(DescribeTableCommand).resolves({ Table: onDemandTable() });
    dynamodbMock
      .on(ListTagsOfResourceCommand)
      .resolvesOnce({
        Tags: [
          { Key: 'keep', Value: '1' },
          { Key: 'drop', Value: '2' },
        ],
      })
      .resolves({
        Tags: [
          { Key: 'keep', Value: '1' },
          { Key: 'add', Value: '3' },
        ],
      });
    dynamodbMock.on(UntagResourceCommand).resolves({});
    dynamodbMock.on(TagResourceCommand).resolves({});

    // Act
    await service.setTags('orders', { keep: '1', add: '3' });

    // Assert
    expect(dynamodbMock.commandCalls(UntagResourceCommand)[0]?.args[0].input.TagKeys).toEqual([
      'drop',
    ]);
    expect(dynamodbMock.commandCalls(TagResourceCommand)[0]?.args[0].input.Tags).toEqual([
      { Key: 'add', Value: '3' },
    ]);
  });
});
