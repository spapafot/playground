import {
  CreateTableCommand,
  DescribeContinuousBackupsCommand,
  DescribeTableCommand,
  DescribeTimeToLiveCommand,
  GetResourcePolicyCommand,
  PolicyNotFoundException,
  DynamoDBClient,
  ListTablesCommand,
  ListTagsOfResourceCommand,
  ResourceNotFoundException,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-dynamodb';
import { DescribeKeyCommand, KMSClient, NotFoundException } from '@aws-sdk/client-kms';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, onDemandTable } from '../dynamodb-test-fixtures.js';
import { createTablesService } from './tables-service.js';

const dynamodbMock = mockClient(DynamoDBClient);
const kmsMock = mockClient(KMSClient);
const service = createTablesService(createTestContext());

describe('Tables service', () => {
  beforeEach(() => {
    dynamodbMock.reset();
    kmsMock.reset();
  });

  it('should tell an AWS managed key apart and report a missing policy as none', async () => {
    // Arrange
    const keyArn = 'arn:aws:kms:us-east-1:000000000000:key/aws-dynamodb';
    dynamodbMock.on(DescribeTableCommand).resolves({
      Table: onDemandTable({
        SSEDescription: { Status: 'ENABLED', SSEType: 'KMS', KMSMasterKeyArn: keyArn },
      }),
    });
    dynamodbMock.on(DescribeTimeToLiveCommand).resolves({});
    dynamodbMock.on(ListTagsOfResourceCommand).resolves({ Tags: [] });
    dynamodbMock.on(DescribeContinuousBackupsCommand).resolves({});
    dynamodbMock
      .on(GetResourcePolicyCommand)
      .rejects(new PolicyNotFoundException({ message: 'Policy not found', $metadata: {} }));
    kmsMock.on(DescribeKeyCommand).resolves({ KeyMetadata: { KeyId: 'k', KeyManager: 'AWS' } });

    // Act
    const table = await service.getTable('orders');

    // Assert
    expect(table.encryption).toEqual({ type: 'AWS_MANAGED', kmsKeyArn: keyArn });
    expect(table.hasResourcePolicy).toBe(false);
  });

  it('should refuse a customer managed key that does not exist before creating the table', async () => {
    // Arrange
    kmsMock
      .on(DescribeKeyCommand)
      .rejects(new NotFoundException({ message: 'Alias not found', $metadata: {} }));

    // Act
    const create = service.createTable({
      name: 'orders',
      partitionKey: { name: 'pk', type: 'S' },
      billingMode: 'PAY_PER_REQUEST',
      tableClass: 'STANDARD',
      deletionProtection: false,
      tags: {},
      globalIndexes: [],
      localIndexes: [],
      encryption: { type: 'CUSTOMER_MANAGED', kmsKeyId: 'alias/missing' },
    });

    // Assert
    await expect(create).rejects.toMatchObject({
      message: "The AWS KMS key alias/missing doesn't exist.",
      $metadata: { httpStatusCode: 400 },
    });
    expect(dynamodbMock.commandCalls(CreateTableCommand)).toHaveLength(0);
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

  it('should keep tags that were added elsewhere and the tags of AWS', async () => {
    // Arrange
    dynamodbMock.on(DescribeTableCommand).resolves({ Table: onDemandTable() });
    const current = [
      { Key: 'aws:cloudformation:stack-name', Value: 'shop' },
      { Key: 'elsewhere', Value: '1' },
      { Key: 'team', Value: 'a' },
    ];
    dynamodbMock
      .on(ListTagsOfResourceCommand)
      .resolvesOnce({ Tags: current })
      .resolves({ Tags: [...current.slice(0, 2), { Key: 'team', Value: 'b' }] });
    dynamodbMock.on(TagResourceCommand).resolves({});

    // Act
    await service.setTags('orders', { team: 'b' }, { team: 'a' });

    // Assert
    expect(dynamodbMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
    expect(dynamodbMock.commandCalls(TagResourceCommand)[0]?.args[0].input.Tags).toEqual([
      { Key: 'team', Value: 'b' },
    ]);
  });

  it('should put removed tags back when the new ones are refused', async () => {
    // Arrange
    dynamodbMock.on(DescribeTableCommand).resolves({ Table: onDemandTable() });
    dynamodbMock.on(ListTagsOfResourceCommand).resolves({ Tags: [{ Key: 'drop', Value: '2' }] });
    dynamodbMock.on(UntagResourceCommand).resolves({});
    dynamodbMock.on(TagResourceCommand).rejectsOnce(new Error('Too many tags')).resolves({});

    // Act
    const save = service.setTags('orders', { add: '3' }, { drop: '2' });

    // Assert
    await expect(save).rejects.toThrow('Too many tags');
    expect(dynamodbMock.commandCalls(TagResourceCommand)[1]?.args[0].input.Tags).toEqual([
      { Key: 'drop', Value: '2' },
    ]);
  });
});
