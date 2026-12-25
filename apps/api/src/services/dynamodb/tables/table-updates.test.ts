import { describe, expect, it } from 'vitest';
import { GLOBAL_INDEX, onDemandTable } from '../dynamodb-test-fixtures.js';
import { buildTableUpdate } from './table-updates.js';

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

  it('should keep the write units as they are now when only the read units come in', () => {
    // Arrange
    const description = onDemandTable({
      BillingModeSummary: { BillingMode: 'PROVISIONED' },
      ProvisionedThroughput: { ReadCapacityUnits: 5, WriteCapacityUnits: 40 },
    });

    // Act
    const update = buildTableUpdate(description, { readCapacity: 9 });

    // Assert
    expect(update).toEqual({
      ProvisionedThroughput: { ReadCapacityUnits: 9, WriteCapacityUnits: 40 },
    });
  });

  it('should refuse capacity units alone for a table that is on-demand by now', () => {
    // Act
    const build = () => buildTableUpdate(onDemandTable(), { readCapacity: 9 });

    // Assert
    expect(build).toThrow('The table is in on-demand mode');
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

describe('buildTableUpdate for settings pages', () => {
  it('should change the table class only when it differs', () => {
    // Arrange
    const description = onDemandTable({
      TableClassSummary: { TableClass: 'STANDARD_INFREQUENT_ACCESS' },
    });

    // Act
    const same = buildTableUpdate(description, { tableClass: 'STANDARD_INFREQUENT_ACCESS' });
    const changed = buildTableUpdate(description, { tableClass: 'STANDARD' });

    // Assert
    expect(same).toBeNull();
    expect(changed).toEqual({ TableClass: 'STANDARD' });
  });

  it.each([
    ['AWS_OWNED', { type: 'AWS_MANAGED' }, { Enabled: true, SSEType: 'KMS' }],
    ['AWS_MANAGED', { type: 'AWS_OWNED' }, { Enabled: false }],
    [
      'AWS_MANAGED',
      { type: 'CUSTOMER_MANAGED', kmsKeyId: 'alias/mine' },
      { Enabled: true, SSEType: 'KMS', KMSMasterKeyId: 'alias/mine' },
    ],
  ] as const)('should move a table from %s to the wanted key', (current, wanted, expected) => {
    // Act
    const update = buildTableUpdate(onDemandTable(), { encryption: wanted }, current);

    // Assert
    expect(update).toEqual({ SSESpecification: expected });
  });

  it('should send nothing when the table already uses the wanted key', () => {
    // Arrange
    const keyArn = 'arn:aws:kms:us-east-1:000000000000:key/1';
    const description = onDemandTable({
      SSEDescription: { Status: 'ENABLED', SSEType: 'KMS', KMSMasterKeyArn: keyArn },
    });

    // Act
    const update = buildTableUpdate(
      description,
      { encryption: { type: 'CUSTOMER_MANAGED', kmsKeyId: keyArn } },
      'CUSTOMER_MANAGED',
    );

    // Assert
    expect(update).toBeNull();
  });

  it('should set warm throughput when it differs', () => {
    // Arrange
    const description = onDemandTable({
      WarmThroughput: { ReadUnitsPerSecond: 12000, WriteUnitsPerSecond: 4000 },
    });

    // Act
    const update = buildTableUpdate(description, {
      warmThroughput: { readUnitsPerSecond: 15000, writeUnitsPerSecond: 4000 },
    });

    // Assert
    expect(update).toEqual({
      WarmThroughput: { ReadUnitsPerSecond: 15000, WriteUnitsPerSecond: 4000 },
    });
  });

  it('should update the warm throughput of the global indexes that change', () => {
    // Arrange
    const description = onDemandTable({
      GlobalSecondaryIndexes: [
        {
          ...GLOBAL_INDEX,
          WarmThroughput: { ReadUnitsPerSecond: 12000, WriteUnitsPerSecond: 4000 },
        },
        {
          ...GLOBAL_INDEX,
          IndexName: 'by-other',
          WarmThroughput: { ReadUnitsPerSecond: 12000, WriteUnitsPerSecond: 4000 },
        },
      ],
    });

    // Act
    const update = buildTableUpdate(description, {
      indexWarmThroughput: [
        { indexName: 'by-gpk', readUnitsPerSecond: 13000, writeUnitsPerSecond: 4000 },
        { indexName: 'by-other', readUnitsPerSecond: 12000, writeUnitsPerSecond: 4000 },
      ],
    });

    // Assert
    expect(update).toEqual({
      GlobalSecondaryIndexUpdates: [
        {
          Update: {
            IndexName: 'by-gpk',
            WarmThroughput: { ReadUnitsPerSecond: 13000, WriteUnitsPerSecond: 4000 },
          },
        },
      ],
    });
  });

  it('should refuse warm throughput for an index the table does not have', () => {
    // Act
    const update = () =>
      buildTableUpdate(onDemandTable(), {
        indexWarmThroughput: [
          { indexName: 'missing', readUnitsPerSecond: 13000, writeUnitsPerSecond: 4000 },
        ],
      });

    // Assert
    expect(update).toThrow('The table has no global index named missing.');
  });

  it('should turn a stream on and off, and refuse another view type while it is on', () => {
    // Arrange
    const withStream = onDemandTable({
      StreamSpecification: { StreamEnabled: true, StreamViewType: 'KEYS_ONLY' },
    });

    // Act
    const turnOn = buildTableUpdate(onDemandTable(), {
      stream: { enabled: true, viewType: 'NEW_IMAGE' },
    });
    const turnOff = buildTableUpdate(withStream, { stream: { enabled: false } });
    const change = () =>
      buildTableUpdate(withStream, { stream: { enabled: true, viewType: 'NEW_IMAGE' } });

    // Assert
    expect(turnOn).toEqual({
      StreamSpecification: { StreamEnabled: true, StreamViewType: 'NEW_IMAGE' },
    });
    expect(turnOff).toEqual({ StreamSpecification: { StreamEnabled: false } });
    expect(change).toThrow('Turn off the stream before you choose another view type.');
  });
});
