import {
  BatchWriteItemCommand,
  ConditionalCheckFailedException,
  DescribeTableCommand,
  DynamoDBClient,
  PutItemCommand,
  QueryCommand,
} from '@aws-sdk/client-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { GLOBAL_INDEX, onDemandTable } from '../dynamodb-test-fixtures.js';
import { createItemsService, decodeNextToken, encodeNextToken } from './items-service.js';

const dynamodbMock = mockClient(DynamoDBClient);
const service = createItemsService({
  dynamodb: () => new DynamoDBClient({ region: 'us-east-1' }),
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

describe('Items service', () => {
  beforeEach(() => {
    dynamodbMock.reset();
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
