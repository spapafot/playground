import {
  BatchWriteItemCommand,
  ConditionalCheckFailedException,
  DescribeTableCommand,
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  QueryCommand,
  UpdateItemCommand,
} from '@aws-sdk/client-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, GLOBAL_INDEX, onDemandTable } from '../dynamodb-test-fixtures.js';
import { createItemsService, decodeNextToken, encodeNextToken } from './items-service.js';

const dynamodbMock = mockClient(DynamoDBClient);
const service = createItemsService(createTestContext());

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

  it('should update only the attributes that changed since the item was loaded', async () => {
    // Arrange
    dynamodbMock.on(DescribeTableCommand).resolves({ Table: onDemandTable() });
    dynamodbMock.on(UpdateItemCommand).resolves({});
    const key = { pk: { S: 'a' }, sk: { N: '1' } };
    const loaded = { ...key, name: { S: 'old' }, note: { S: 'x' }, visits: { N: '1' } };

    // Act
    await service.putItem(
      'orders',
      { ...key, name: { S: 'new' }, visits: { N: '1' }, blob: { B: 'AQI=' } },
      'replace',
      loaded,
    );

    // Assert
    expect(dynamodbMock.commandCalls(PutItemCommand)).toHaveLength(0);
    expect(dynamodbMock.commandCalls(UpdateItemCommand)[0]?.args[0].input).toEqual({
      TableName: 'orders',
      Key: key,
      ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
      UpdateExpression: 'SET #a0 = :n0, #a2 = :n2 REMOVE #a1',
      ConditionExpression:
        'attribute_exists(#pk) AND #a0 = :l0 AND #a1 = :l1 AND attribute_not_exists(#a2)',
      ExpressionAttributeNames: { '#pk': 'pk', '#a0': 'name', '#a1': 'note', '#a2': 'blob' },
      ExpressionAttributeValues: {
        ':n0': { S: 'new' },
        ':l0': { S: 'old' },
        ':l1': { S: 'x' },
        ':n2': { B: new Uint8Array([1, 2]) },
      },
    });
  });

  it.each([
    ['an attribute has another value by now', { pk: { S: 'a' } }, 'ChangedSinceOpened'],
    ['the item is gone', undefined, 'ConditionalCheckFailedException'],
  ])('should answer 409 to an edited item when %s', async (_case, storedItem, name) => {
    // Arrange
    dynamodbMock.on(DescribeTableCommand).resolves({ Table: onDemandTable() });
    dynamodbMock.on(UpdateItemCommand).rejects(
      new ConditionalCheckFailedException({
        message: 'The conditional request failed',
        Item: storedItem,
        $metadata: {},
      }),
    );
    const loaded = { pk: { S: 'a' }, sk: { N: '1' }, name: { S: 'old' } };

    // Act
    const save = service.putItem('orders', { ...loaded, name: { S: 'new' } }, 'replace', loaded);

    // Assert
    await expect(save).rejects.toMatchObject({ name, $metadata: { httpStatusCode: 409 } });
  });

  it('should replace an item with too many changes for one update, unless it changed', async () => {
    // Arrange
    dynamodbMock.on(DescribeTableCommand).resolves({ Table: onDemandTable() });
    const loaded = { pk: { S: 'a' }, sk: { N: '1' } };
    dynamodbMock
      .on(GetItemCommand)
      .resolvesOnce({ Item: loaded })
      .resolves({ Item: { ...loaded, name: { S: 'elsewhere' } } });
    dynamodbMock.on(PutItemCommand).resolves({});
    const attributes = Array.from({ length: 101 }, (_, index) => [`a${index}`, { S: 'x' }]);
    const item = { ...loaded, ...Object.fromEntries(attributes) };

    // Act
    await service.putItem('orders', item, 'replace', loaded);
    const secondSave = service.putItem('orders', item, 'replace', loaded);

    // Assert
    await expect(secondSave).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(dynamodbMock.commandCalls(PutItemCommand)).toHaveLength(1);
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
