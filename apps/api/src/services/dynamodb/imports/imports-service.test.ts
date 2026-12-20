import {
  DynamoDBClient,
  ImportTableCommand,
  ResourceInUseException,
} from '@aws-sdk/client-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../dynamodb-test-fixtures.js';
import { createImportsService, type ImportInput } from './imports-service.js';

const dynamodbMock = mockClient(DynamoDBClient);
const service = createImportsService(createTestContext());

const INPUT: ImportInput = {
  s3Bucket: 'bucket',
  s3KeyPrefix: 'data/',
  format: 'CSV',
  compression: 'NONE',
  csvDelimiter: ';',
  table: {
    name: 'imported',
    partitionKey: { name: 'pk', type: 'S' },
    billingMode: 'PROVISIONED',
    readCapacity: 2,
    writeCapacity: 3,
    globalIndexes: [
      {
        name: 'by-status',
        partitionKey: { name: 'status', type: 'S' },
        projectionType: 'ALL',
        nonKeyAttributes: [],
      },
    ],
    encryption: { type: 'AWS_OWNED' },
  },
};

describe('Imports service', () => {
  beforeEach(() => {
    dynamodbMock.reset();
  });

  it('should create the table with its indexes, capacity and CSV options', async () => {
    // Arrange
    dynamodbMock
      .on(ImportTableCommand)
      .resolves({ ImportTableDescription: { ImportArn: 'i1', ImportStatus: 'IN_PROGRESS' } });

    // Act
    const started = await service.importTable(INPUT);

    // Assert
    expect(started).toMatchObject({ arn: 'i1', status: 'IN_PROGRESS' });
    const input = dynamodbMock.commandCalls(ImportTableCommand)[0]?.args[0].input;
    expect(input?.InputFormatOptions).toEqual({ Csv: { Delimiter: ';', HeaderList: undefined } });
    expect(input?.TableCreationParameters).toMatchObject({
      TableName: 'imported',
      BillingMode: 'PROVISIONED',
      ProvisionedThroughput: { ReadCapacityUnits: 2, WriteCapacityUnits: 3 },
      AttributeDefinitions: [
        { AttributeName: 'pk', AttributeType: 'S' },
        { AttributeName: 'status', AttributeType: 'S' },
      ],
    });
    expect(
      input?.TableCreationParameters?.GlobalSecondaryIndexes?.[0]?.ProvisionedThroughput,
    ).toEqual({ ReadCapacityUnits: 2, WriteCapacityUnits: 3 });
  });

  it('should report a taken table name as a conflict', async () => {
    // Arrange
    dynamodbMock
      .on(ImportTableCommand)
      .rejects(new ResourceInUseException({ message: 'Table already exists', $metadata: {} }));

    // Act
    const start = service.importTable(INPUT);

    // Assert
    await expect(start).rejects.toMatchObject({
      message: 'A table named imported already exists.',
      $metadata: { httpStatusCode: 409 },
    });
  });
});
