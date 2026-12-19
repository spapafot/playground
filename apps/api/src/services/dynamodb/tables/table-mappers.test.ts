import { describe, expect, it } from 'vitest';
import { GLOBAL_INDEX, onDemandTable, TABLE_ARN } from '../dynamodb-test-fixtures.js';
import { type TableDetailExtras, toTableDetail, toTableSummary } from './table-mappers.js';

const NO_EXTRAS: TableDetailExtras = {
  timeToLive: undefined,
  tags: {},
  encryptionType: 'AWS_OWNED',
  continuousBackups: undefined,
  hasResourcePolicy: false,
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
      GlobalSecondaryIndexes: [
        {
          ...GLOBAL_INDEX,
          WarmThroughput: {
            ReadUnitsPerSecond: 13000,
            WriteUnitsPerSecond: 5000,
            Status: 'ACTIVE',
          },
        },
      ],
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
    const detail = toTableDetail(description, NO_EXTRAS);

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
        warmThroughput: { readUnitsPerSecond: 13000, writeUnitsPerSecond: 5000, status: 'ACTIVE' },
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
        warmThroughput: null,
      },
    ]);
  });

  it('should report TTL, the KMS key with its manager, the stream and warm throughput', () => {
    // Arrange
    const description = onDemandTable({
      SSEDescription: { Status: 'ENABLED', SSEType: 'KMS', KMSMasterKeyArn: 'arn:aws:kms:key/1' },
      StreamSpecification: { StreamEnabled: true, StreamViewType: 'NEW_IMAGE' },
      LatestStreamArn: `${TABLE_ARN}/stream/1`,
      WarmThroughput: { ReadUnitsPerSecond: 12000, WriteUnitsPerSecond: 4000, Status: 'ACTIVE' },
    });

    // Act
    const detail = toTableDetail(description, {
      ...NO_EXTRAS,
      timeToLive: { TimeToLiveStatus: 'ENABLED', AttributeName: 'expiresAt' },
      encryptionType: 'CUSTOMER_MANAGED',
      hasResourcePolicy: true,
    });

    // Assert
    expect(detail.ttl).toEqual({ status: 'ENABLED', attributeName: 'expiresAt' });
    expect(detail.encryption).toEqual({
      type: 'CUSTOMER_MANAGED',
      kmsKeyArn: 'arn:aws:kms:key/1',
    });
    expect(detail.stream).toEqual({
      enabled: true,
      viewType: 'NEW_IMAGE',
      arn: `${TABLE_ARN}/stream/1`,
    });
    expect(detail.warmThroughput).toEqual({
      readUnitsPerSecond: 12000,
      writeUnitsPerSecond: 4000,
      status: 'ACTIVE',
    });
    expect(detail.hasResourcePolicy).toBe(true);
  });

  it('should report point-in-time recovery with its period and restorable times', () => {
    // Arrange
    const earliest = new Date('2026-12-01T00:00:00.000Z');
    const latest = new Date('2026-12-18T00:00:00.000Z');

    // Act
    const detail = toTableDetail(onDemandTable(), {
      ...NO_EXTRAS,
      continuousBackups: {
        ContinuousBackupsStatus: 'ENABLED',
        PointInTimeRecoveryDescription: {
          PointInTimeRecoveryStatus: 'ENABLED',
          RecoveryPeriodInDays: 10,
          EarliestRestorableDateTime: earliest,
          LatestRestorableDateTime: latest,
        },
      },
    });

    // Assert
    expect(detail.pointInTimeRecovery).toEqual({
      enabled: true,
      recoveryPeriodInDays: 10,
      earliestRestorableTime: earliest.toISOString(),
      latestRestorableTime: latest.toISOString(),
    });
  });

  it('should default to the AWS-owned key and TTL off', () => {
    // Act
    const detail = toTableDetail(onDemandTable(), {
      ...NO_EXTRAS,
      timeToLive: { TimeToLiveStatus: 'DISABLED' },
      // A key type for a table without SSEDescription must not leak into the detail
      encryptionType: 'AWS_MANAGED',
    });

    // Assert
    expect(detail.ttl).toEqual({ status: 'DISABLED', attributeName: null });
    expect(detail.encryption).toEqual({ type: 'AWS_OWNED', kmsKeyArn: null });
    expect(detail.stream).toEqual({ enabled: false, viewType: null, arn: null });
    expect(detail.pointInTimeRecovery.enabled).toBe(false);
  });
});
