import { DescribeTableCommand, DynamoDBClient, UpdateTableCommand } from '@aws-sdk/client-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, onDemandTable } from '../dynamodb-test-fixtures.js';
import { createIndexesService } from './indexes-service.js';

const dynamodbMock = mockClient(DynamoDBClient);
const service = createIndexesService(createTestContext());

describe('Indexes service', () => {
  beforeEach(() => {
    dynamodbMock.reset();
    dynamodbMock.on(UpdateTableCommand).resolves({});
  });

  it("should give a new index on a provisioned table the table's capacity", async () => {
    // Arrange
    dynamodbMock.on(DescribeTableCommand).resolves({
      Table: onDemandTable({
        BillingModeSummary: { BillingMode: 'PROVISIONED' },
        ProvisionedThroughput: { ReadCapacityUnits: 4, WriteCapacityUnits: 2 },
      }),
    });

    // Act
    await service.createGlobalIndex('orders', {
      name: 'by-status',
      partitionKey: { name: 'status', type: 'S' },
      projectionType: 'ALL',
      nonKeyAttributes: [],
    });

    // Assert
    const input = dynamodbMock.commandCalls(UpdateTableCommand)[0]?.args[0].input;
    expect(input?.AttributeDefinitions).toContainEqual({
      AttributeName: 'status',
      AttributeType: 'S',
    });
    expect(input?.GlobalSecondaryIndexUpdates?.[0]?.Create).toMatchObject({
      IndexName: 'by-status',
      ProvisionedThroughput: { ReadCapacityUnits: 4, WriteCapacityUnits: 2 },
    });
  });

  it('should send no capacity for an index on an on-demand table', async () => {
    // Arrange
    dynamodbMock.on(DescribeTableCommand).resolves({ Table: onDemandTable() });

    // Act
    await service.createGlobalIndex('orders', {
      name: 'by-status',
      partitionKey: { name: 'status', type: 'S' },
      projectionType: 'KEYS_ONLY',
      nonKeyAttributes: [],
    });

    // Assert
    const create =
      dynamodbMock.commandCalls(UpdateTableCommand)[0]?.args[0].input
        .GlobalSecondaryIndexUpdates?.[0]?.Create;
    expect(create?.ProvisionedThroughput).toBeUndefined();
    expect(create?.Projection).toEqual({ ProjectionType: 'KEYS_ONLY' });
  });
});
