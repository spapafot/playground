import { DynamoDBClient, ExecuteStatementCommand } from '@aws-sdk/client-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../dynamodb-test-fixtures.js';
import { createPartiqlService } from './partiql-service.js';

const dynamodbMock = mockClient(DynamoDBClient);
const service = createPartiqlService(createTestContext());

describe('PartiQL service', () => {
  beforeEach(() => {
    dynamodbMock.reset();
  });

  it('should send typed parameters and return items with the next page token', async () => {
    // Arrange
    dynamodbMock.on(ExecuteStatementCommand).resolves({
      Items: [{ pk: { S: 'a' }, data: { B: new Uint8Array([1, 2]) } }],
      NextToken: 'next',
    });

    // Act
    const result = await service.executeStatement({
      statement: 'SELECT * FROM "orders" WHERE pk = ?',
      parameters: [{ S: 'a' }],
      limit: 1,
    });

    // Assert
    expect(result).toEqual({ items: [{ pk: { S: 'a' }, data: { B: 'AQI=' } }], nextToken: 'next' });
    expect(dynamodbMock.commandCalls(ExecuteStatementCommand)[0]?.args[0].input).toEqual({
      Statement: 'SELECT * FROM "orders" WHERE pk = ?',
      Parameters: [{ S: 'a' }],
      NextToken: undefined,
      Limit: 1,
    });
  });

  it('should leave parameters out when the statement has none', async () => {
    // Arrange
    dynamodbMock.on(ExecuteStatementCommand).resolves({});

    // Act
    const result = await service.executeStatement({ statement: 'SELECT 1', parameters: [] });

    // Assert
    expect(result).toEqual({ items: [], nextToken: null });
    expect(
      dynamodbMock.commandCalls(ExecuteStatementCommand)[0]?.args[0].input.Parameters,
    ).toBeUndefined();
  });
});
