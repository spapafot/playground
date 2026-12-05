import {
  BatchWriteItemCommand,
  ConditionalCheckFailedException,
  DescribeTableCommand,
  DynamoDBClient,
  ListTablesCommand,
  ListTagsOfResourceCommand,
  PutItemCommand,
  QueryCommand,
  ResourceNotFoundException,
  type TableDescription,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildTableUpdate,
  createDynamodbService,
  decodeNextToken,
  diffTags,
  encodeNextToken,
  toTableDetail,
  toTableSummary,
} from './dynamodb-service.js';

const TABLE_ARN = 'arn:aws:dynamodb:us-east-1:000000000000:table/orders';
const CREATED_AT = new Date('2026-11-14T08:00:00.000Z');

const dynamodbMock = mockClient(DynamoDBClient);
const service = createDynamodbService(() => new DynamoDBClient({ region: 'us-east-1' }));

function onDemandTable(changes: Partial<TableDescription> = {}): TableDescription {
  return {
    TableName: 'orders',
    TableArn: TABLE_ARN,
    TableStatus: 'ACTIVE',
    CreationDateTime: CREATED_AT,
    AttributeDefinitions: [
      { AttributeName: 'pk', AttributeType: 'S' },
      { AttributeName: 'sk', AttributeType: 'N' },
      { AttributeName: 'gpk', AttributeType: 'B' },
    ],
    KeySchema: [
      { AttributeName: 'pk', KeyType: 'HASH' },
      { AttributeName: 'sk', KeyType: 'RANGE' },
    ],
    BillingModeSummary: { BillingMode: 'PAY_PER_REQUEST' },
    ProvisionedThroughput: { ReadCapacityUnits: 0, WriteCapacityUnits: 0 },
    TableSizeBytes: 403,
    ItemCount: 1,
    DeletionProtectionEnabled: false,
    ...changes,
  };
}

const GLOBAL_INDEX = {
  IndexName: 'by-gpk',
  IndexStatus: 'ACTIVE' as const,
  KeySchema: [{ AttributeName: 'gpk', KeyType: 'HASH' as const }],
  Projection: { ProjectionType: 'INCLUDE' as const, NonKeyAttributes: ['a', 'b'] },
  ProvisionedThroughput: { ReadCapacityUnits: 3, WriteCapacityUnits: 4 },
  IndexSizeBytes: 10,
  ItemCount: 2,
};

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

describe('page tokens', () => {
  it('should round trip a last evaluated key with binary and number values', () => {
    // Arrange
    const lastEvaluatedKey = { pk: { B: new Uint8Array([0, 255]) }, sk: { N: '10' } };

    // Act
    const token = encodeNextToken(lastEvaluatedKey);

    // Assert
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeNextToken(token ?? undefined)).toEqual(lastEvaluatedKey);
  });

  it('should return no token when DynamoDB returned no last evaluated key', () => {
    // Act / Assert
    expect(encodeNextToken(undefined)).toBeNull();
    expect(encodeNextToken({})).toBeNull();
  });

  it('should reject a token that is not one of ours with a 400 error', () => {
    // Act
    const decode = () => decodeNextToken('bm90LWpzb24');

    // Assert
    expect(decode).toThrow('nextToken: the page token is not valid.');
    expect(decode).toThrow(expect.objectContaining({ $metadata: { httpStatusCode: 400 } }));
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

describe('DynamoDB service', () => {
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

  it('should answer 409 when creating an item whose key already exists', async () => {
    // Arrange
    dynamodbMock.on(DescribeTableCommand).resolves({ Table: onDemandTable() });
    dynamodbMock.on(PutItemCommand).rejects(
      new ConditionalCheckFailedException({
        message: 'The conditional request failed',
        $metadata: {},
      }),
    );

    // Act
    const put = service.putItem('orders', { pk: { S: 'a' }, sk: { N: '1' } }, 'create');

    // Assert
    await expect(put).rejects.toMatchObject({
      name: 'ConditionalCheckFailedException',
      message: 'An item with the same key already exists.',
      $metadata: { httpStatusCode: 409 },
    });
    expect(dynamodbMock.commandCalls(PutItemCommand)[0]?.args[0].input).toMatchObject({
      ConditionExpression: 'attribute_not_exists(#pk)',
      ExpressionAttributeNames: { '#pk': 'pk' },
    });
  });

  it('should require an existing item when replacing one', async () => {
    // Arrange
    dynamodbMock.on(DescribeTableCommand).resolves({ Table: onDemandTable() });
    dynamodbMock.on(PutItemCommand).resolves({});

    // Act
    await service.putItem('orders', { pk: { S: 'a' }, sk: { N: '1' } }, 'replace');

    // Assert
    expect(dynamodbMock.commandCalls(PutItemCommand)[0]?.args[0].input.ConditionExpression).toBe(
      'attribute_exists(#pk)',
    );
  });

  it('should delete items in batches of 25, drop repeated keys and retry unprocessed ones', async () => {
    // Arrange
    const keys = Array.from({ length: 30 }, (_, index) => ({ pk: { S: `k${index}` } }));
    const repeatedKey = { pk: { S: 'k0' } };
    const unprocessed = [{ DeleteRequest: { Key: { pk: { S: 'k3' } } } }];
    dynamodbMock
      .on(BatchWriteItemCommand)
      .resolvesOnce({ UnprocessedItems: { orders: unprocessed } })
      .resolves({ UnprocessedItems: {} });

    // Act
    const deleted = await service.deleteItems('orders', [...keys, repeatedKey]);

    // Assert
    const batchSizes = dynamodbMock
      .commandCalls(BatchWriteItemCommand)
      .map((call) => call.args[0].input.RequestItems?.orders?.length);
    expect(deleted).toBe(30);
    expect(batchSizes).toEqual([25, 1, 5]);
  });

  it('should query an index with the key names and types of that index', async () => {
    // Arrange
    dynamodbMock.on(DescribeTableCommand).resolves({
      Table: onDemandTable({ GlobalSecondaryIndexes: [GLOBAL_INDEX] }),
    });
    dynamodbMock
      .on(QueryCommand)
      .resolves({ Items: [{ gpk: { B: new Uint8Array([1]) } }], Count: 1, ScannedCount: 1 });

    // Act
    const page = await service.query('orders', {
      indexName: 'by-gpk',
      partitionKeyValue: 'AQ==',
      filters: [],
      limit: 50,
    });

    // Assert
    expect(page).toEqual({
      items: [{ gpk: { B: 'AQ==' } }],
      nextToken: null,
      count: 1,
      scannedCount: 1,
    });
    expect(dynamodbMock.commandCalls(QueryCommand)[0]?.args[0].input).toMatchObject({
      IndexName: 'by-gpk',
      KeyConditionExpression: '#n0 = :v0',
      ExpressionAttributeNames: { '#n0': 'gpk' },
      ExpressionAttributeValues: { ':v0': { B: new Uint8Array([1]) } },
    });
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

  it('should answer 404 when the item does not exist', async () => {
    // Arrange
    dynamodbMock.onAnyCommand().resolves({});

    // Act
    const get = service.getItem('orders', { pk: { S: 'missing' } });

    // Assert
    await expect(get).rejects.toMatchObject({
      name: 'ItemNotFound',
      $metadata: { httpStatusCode: 404 },
    });
  });
});
