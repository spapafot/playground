import { describe, expect, it } from 'vitest';
import { buildCreateTableCommandInput, type CreateTableInput } from './create-table-input.js';

function createInput(changes: Partial<CreateTableInput> = {}): CreateTableInput {
  return {
    name: 'orders',
    partitionKey: { name: 'pk', type: 'S' },
    sortKey: { name: 'sk', type: 'N' },
    billingMode: 'PAY_PER_REQUEST',
    tableClass: 'STANDARD',
    deletionProtection: false,
    tags: {},
    globalIndexes: [],
    localIndexes: [],
    encryption: { type: 'AWS_OWNED' },
    ...changes,
  };
}

describe('buildCreateTableCommandInput', () => {
  it('should define every key attribute of the table and its indexes once', () => {
    // Arrange
    const input = createInput({
      globalIndexes: [
        {
          name: 'by-status',
          partitionKey: { name: 'status', type: 'S' },
          sortKey: { name: 'sk', type: 'N' },
          projectionType: 'INCLUDE',
          nonKeyAttributes: ['total'],
        },
      ],
      localIndexes: [
        {
          name: 'by-date',
          sortKey: { name: 'date', type: 'S' },
          projectionType: 'KEYS_ONLY',
          nonKeyAttributes: ['ignored'],
        },
      ],
    });

    // Act
    const command = buildCreateTableCommandInput(input);

    // Assert
    expect(command.AttributeDefinitions).toEqual([
      { AttributeName: 'pk', AttributeType: 'S' },
      { AttributeName: 'sk', AttributeType: 'N' },
      { AttributeName: 'status', AttributeType: 'S' },
      { AttributeName: 'date', AttributeType: 'S' },
    ]);
    expect(command.GlobalSecondaryIndexes?.[0]?.Projection).toEqual({
      ProjectionType: 'INCLUDE',
      NonKeyAttributes: ['total'],
    });
    expect(command.LocalSecondaryIndexes?.[0]).toEqual({
      IndexName: 'by-date',
      KeySchema: [
        { AttributeName: 'pk', KeyType: 'HASH' },
        { AttributeName: 'date', KeyType: 'RANGE' },
      ],
      Projection: { ProjectionType: 'KEYS_ONLY' },
    });
  });

  it("should give provisioned global indexes the table's capacity unless they set their own", () => {
    // Arrange
    const input = createInput({
      billingMode: 'PROVISIONED',
      readCapacity: 5,
      writeCapacity: 6,
      globalIndexes: [
        {
          name: 'inherits',
          partitionKey: { name: 'a', type: 'S' },
          projectionType: 'ALL',
          nonKeyAttributes: [],
        },
        {
          name: 'own-capacity',
          partitionKey: { name: 'b', type: 'S' },
          projectionType: 'ALL',
          nonKeyAttributes: [],
          readCapacity: 1,
          writeCapacity: 2,
        },
      ],
    });

    // Act
    const command = buildCreateTableCommandInput(input);

    // Assert
    expect(command.GlobalSecondaryIndexes?.map((index) => index.ProvisionedThroughput)).toEqual([
      { ReadCapacityUnits: 5, WriteCapacityUnits: 6 },
      { ReadCapacityUnits: 1, WriteCapacityUnits: 2 },
    ]);
  });

  it('should refuse an attribute used as a key with two types', () => {
    // Arrange
    const input = createInput({
      globalIndexes: [
        {
          name: 'by-sk',
          partitionKey: { name: 'sk', type: 'S' },
          projectionType: 'ALL',
          nonKeyAttributes: [],
        },
      ],
    });

    // Act
    const build = () => buildCreateTableCommandInput(input);

    // Assert
    expect(build).toThrow('The attribute sk is used as a key with two types.');
  });

  it('should refuse local indexes on a table without a sort key', () => {
    // Arrange
    const input = createInput({
      sortKey: undefined,
      localIndexes: [
        {
          name: 'by-date',
          sortKey: { name: 'date', type: 'S' },
          projectionType: 'ALL',
          nonKeyAttributes: [],
        },
      ],
    });

    // Act / Assert
    expect(() => buildCreateTableCommandInput(input)).toThrow(
      'Local secondary indexes need a table with a sort key.',
    );
  });

  it.each([
    [{ type: 'AWS_OWNED' } as const, undefined],
    [{ type: 'AWS_MANAGED' } as const, { Enabled: true, SSEType: 'KMS' }],
    [
      { type: 'CUSTOMER_MANAGED', kmsKeyId: 'alias/mine' } as const,
      { Enabled: true, SSEType: 'KMS', KMSMasterKeyId: 'alias/mine' },
    ],
  ])('should encrypt with %o', (encryption, expected) => {
    // Act
    const command = buildCreateTableCommandInput(createInput({ encryption }));

    // Assert
    expect(command.SSESpecification).toEqual(expected);
  });

  it('should pass warm throughput and the resource policy through', () => {
    // Arrange
    const policy = '{"Version":"2012-10-17","Statement":[]}';

    // Act
    const command = buildCreateTableCommandInput(
      createInput({
        warmThroughput: { readUnitsPerSecond: 13000, writeUnitsPerSecond: 5000 },
        resourcePolicy: policy,
      }),
    );

    // Assert
    expect(command.WarmThroughput).toEqual({
      ReadUnitsPerSecond: 13000,
      WriteUnitsPerSecond: 5000,
    });
    expect(command.ResourcePolicy).toBe(policy);
  });
});
