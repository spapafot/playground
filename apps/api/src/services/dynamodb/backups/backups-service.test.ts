import {
  DynamoDBClient,
  ListBackupsCommand,
  RestoreTableFromBackupCommand,
  RestoreTableToPointInTimeCommand,
  TableAlreadyExistsException,
} from '@aws-sdk/client-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../dynamodb-test-fixtures.js';
import { createBackupsService, toBackupDetail } from './backups-service.js';

const dynamodbMock = mockClient(DynamoDBClient);
const service = createBackupsService(createTestContext());
const BACKUP_ARN = 'arn:aws:dynamodb:us-east-1:000000000000:table/orders/backup/01-abc';

describe('Backups service', () => {
  beforeEach(() => {
    dynamodbMock.reset();
  });

  it('should list backups of every page, newest first', async () => {
    // Arrange
    dynamodbMock
      .on(ListBackupsCommand)
      .resolvesOnce({
        BackupSummaries: [
          { BackupArn: 'a', BackupName: 'old', BackupCreationDateTime: new Date('2026-01-01') },
        ],
        LastEvaluatedBackupArn: 'a',
      })
      .resolvesOnce({
        BackupSummaries: [
          { BackupArn: 'b', BackupName: 'new', BackupCreationDateTime: new Date('2026-02-01') },
        ],
      });

    // Act
    const backups = await service.listBackups('orders');

    // Assert
    expect(backups.map((backup) => backup.name)).toEqual(['new', 'old']);
    expect(dynamodbMock.commandCalls(ListBackupsCommand)[1]?.args[0].input).toMatchObject({
      TableName: 'orders',
      ExclusiveStartBackupArn: 'a',
    });
  });

  it('should restore without indexes and with the chosen key', async () => {
    // Arrange
    dynamodbMock.on(RestoreTableFromBackupCommand).resolves({});

    // Act
    await service.restoreFromBackup(BACKUP_ARN, {
      targetTableName: 'restored',
      includeIndexes: false,
      encryption: { type: 'AWS_MANAGED' },
      billingMode: 'PROVISIONED',
      readCapacity: 2,
      writeCapacity: 3,
    });

    // Assert
    expect(dynamodbMock.commandCalls(RestoreTableFromBackupCommand)[0]?.args[0].input).toEqual({
      BackupArn: BACKUP_ARN,
      TargetTableName: 'restored',
      BillingModeOverride: 'PROVISIONED',
      ProvisionedThroughputOverride: { ReadCapacityUnits: 2, WriteCapacityUnits: 3 },
      GlobalSecondaryIndexOverride: [],
      LocalSecondaryIndexOverride: [],
      SSESpecificationOverride: { Enabled: true, SSEType: 'KMS' },
    });
  });

  it('should restore to the latest time when no time is given, and report a taken name', async () => {
    // Arrange
    dynamodbMock
      .on(RestoreTableToPointInTimeCommand)
      .rejects(new TableAlreadyExistsException({ message: 'Table already exists', $metadata: {} }));

    // Act
    const restore = service.restoreToPointInTime('orders', {
      targetTableName: 'orders',
      includeIndexes: true,
      encryption: { type: 'AWS_OWNED' },
    });

    // Assert
    await expect(restore).rejects.toMatchObject({
      message: 'A table named orders already exists.',
      $metadata: { httpStatusCode: 409 },
    });
    expect(
      dynamodbMock.commandCalls(RestoreTableToPointInTimeCommand)[0]?.args[0].input,
    ).toMatchObject({ SourceTableName: 'orders', UseLatestRestorableTime: true });
  });
});

describe('toBackupDetail', () => {
  it('should read the source table keys and index names', () => {
    // Act
    const detail = toBackupDetail({
      BackupDetails: {
        BackupArn: BACKUP_ARN,
        BackupName: 'nightly',
        BackupStatus: 'AVAILABLE',
        BackupType: 'USER',
        BackupCreationDateTime: new Date('2026-12-01T00:00:00.000Z'),
        BackupSizeBytes: 10,
      },
      SourceTableDetails: {
        TableName: 'orders',
        TableId: 'id',
        KeySchema: [
          { AttributeName: 'pk', KeyType: 'HASH' },
          { AttributeName: 'sk', KeyType: 'RANGE' },
        ],
        TableCreationDateTime: new Date(),
        ProvisionedThroughput: { ReadCapacityUnits: 0, WriteCapacityUnits: 0 },
        ItemCount: 4,
        BillingMode: 'PAY_PER_REQUEST',
      },
      SourceTableFeatureDetails: { GlobalSecondaryIndexes: [{ IndexName: 'by-status' }] },
    });

    // Assert
    expect(detail).toMatchObject({
      name: 'nightly',
      tableName: 'orders',
      partitionKey: 'pk',
      sortKey: 'sk',
      itemCount: 4,
      globalIndexNames: ['by-status'],
      localIndexNames: [],
      createdAt: '2026-12-01T00:00:00.000Z',
    });
  });
});
