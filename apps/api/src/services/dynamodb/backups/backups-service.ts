import {
  type BackupDescription,
  type BackupSummary,
  type BillingMode,
  CreateBackupCommand,
  DeleteBackupCommand,
  DescribeBackupCommand,
  ListBackupsCommand,
  type ProvisionedThroughput,
  RestoreTableFromBackupCommand,
  RestoreTableToPointInTimeCommand,
  UpdateContinuousBackupsCommand,
} from '@aws-sdk/client-dynamodb';
import type { DynamodbContext } from '../dynamodb-context.js';
import { DynamodbRequestError } from '../dynamodb-errors.js';
import { toSseSpecification } from '../tables/create-table-input.js';
import { assertUsableKey } from '../tables/table-encryption.js';
import type { EncryptionInput } from '../tables/table-updates.js';

const HTTP_CONFLICT = 409;

export type BackupType = 'USER' | 'SYSTEM' | 'AWS_BACKUP';

export interface Backup {
  arn: string;
  name: string;
  status: string;
  type: BackupType;
  tableName: string;
  tableArn: string | null;
  sizeBytes: number | null;
  createdAt: string | null;
  expiresAt: string | null;
}

export interface BackupDetail extends Backup {
  itemCount: number | null;
  billingMode: string | null;
  partitionKey: string | null;
  sortKey: string | null;
  globalIndexNames: string[];
  localIndexNames: string[];
}

/** What a restored table may differ in from its source. */
export interface RestoreOptions {
  targetTableName: string;
  /** False restores the table without its global and local secondary indexes. */
  includeIndexes: boolean;
  encryption: EncryptionInput;
  billingMode?: BillingMode;
  readCapacity?: number;
  writeCapacity?: number;
}

export interface PointInTimeRestoreInput extends RestoreOptions {
  /** An ISO time inside the restore window; omit to restore to the latest restorable time. */
  restoreDateTime?: string;
}

function toBackup(summary: BackupSummary): Backup {
  return {
    arn: summary.BackupArn ?? '',
    name: summary.BackupName ?? '',
    status: summary.BackupStatus ?? 'AVAILABLE',
    type: (summary.BackupType as BackupType | undefined) ?? 'USER',
    tableName: summary.TableName ?? '',
    tableArn: summary.TableArn ?? null,
    sizeBytes: summary.BackupSizeBytes ?? null,
    createdAt: summary.BackupCreationDateTime?.toISOString() ?? null,
    expiresAt: summary.BackupExpiryDateTime?.toISOString() ?? null,
  };
}

export function toBackupDetail(description: BackupDescription): BackupDetail {
  const details = description.BackupDetails;
  const source = description.SourceTableDetails;
  const features = description.SourceTableFeatureDetails;
  const keyOf = (keyType: string) =>
    source?.KeySchema?.find((key) => key.KeyType === keyType)?.AttributeName ?? null;
  return {
    ...toBackup({
      BackupArn: details?.BackupArn,
      BackupName: details?.BackupName,
      BackupStatus: details?.BackupStatus,
      BackupType: details?.BackupType,
      BackupSizeBytes: details?.BackupSizeBytes,
      BackupCreationDateTime: details?.BackupCreationDateTime,
      BackupExpiryDateTime: details?.BackupExpiryDateTime,
      TableName: source?.TableName,
      TableArn: source?.TableArn,
    }),
    itemCount: source?.ItemCount ?? null,
    billingMode: source?.BillingMode ?? null,
    partitionKey: keyOf('HASH'),
    sortKey: keyOf('RANGE'),
    globalIndexNames: (features?.GlobalSecondaryIndexes ?? []).map(
      (index) => index.IndexName ?? '',
    ),
    localIndexNames: (features?.LocalSecondaryIndexes ?? []).map((index) => index.IndexName ?? ''),
  };
}

function toThroughputOverride(options: RestoreOptions): ProvisionedThroughput | undefined {
  return options.billingMode === 'PROVISIONED'
    ? { ReadCapacityUnits: options.readCapacity, WriteCapacityUnits: options.writeCapacity }
    : undefined;
}

/** The overrides both restore calls take; an empty index list drops every index. */
function toRestoreOverrides(options: RestoreOptions) {
  return {
    TargetTableName: options.targetTableName,
    BillingModeOverride: options.billingMode,
    ProvisionedThroughputOverride: toThroughputOverride(options),
    GlobalSecondaryIndexOverride: options.includeIndexes ? undefined : [],
    LocalSecondaryIndexOverride: options.includeIndexes ? undefined : [],
    SSESpecificationOverride: toSseSpecification(options.encryption) ?? { Enabled: false },
  };
}

function isTableTaken(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error.name === 'TableAlreadyExistsException' || error.name === 'TableInUseException')
  );
}

/** A taken target name is a conflict on the name field, not a generic 400. */
async function restoring(targetTableName: string, restore: () => Promise<unknown>): Promise<void> {
  try {
    await restore();
  } catch (error) {
    if (!isTableTaken(error)) throw error;
    throw new DynamodbRequestError(
      'TableAlreadyExistsException',
      `A table named ${targetTableName} already exists.`,
      HTTP_CONFLICT,
    );
  }
}

export function createBackupsService(context: DynamodbContext) {
  const client = () => context.dynamodb();

  async function listBackups(tableName?: string): Promise<Backup[]> {
    const backups: Backup[] = [];
    let startArn: string | undefined;
    do {
      const page = await client().send(
        new ListBackupsCommand({
          TableName: tableName,
          BackupType: 'ALL',
          ExclusiveStartBackupArn: startArn,
        }),
      );
      backups.push(...(page.BackupSummaries ?? []).map(toBackup));
      startArn = page.LastEvaluatedBackupArn;
    } while (startArn);
    return backups.sort((first, second) =>
      (second.createdAt ?? '').localeCompare(first.createdAt ?? ''),
    );
  }

  async function getBackup(backupArn: string): Promise<BackupDetail> {
    const response = await client().send(new DescribeBackupCommand({ BackupArn: backupArn }));
    if (!response.BackupDescription) throw new Error(`No description for ${backupArn}.`);
    return toBackupDetail(response.BackupDescription);
  }

  async function createBackup(tableName: string, backupName: string): Promise<Backup> {
    const response = await client().send(
      new CreateBackupCommand({ TableName: tableName, BackupName: backupName }),
    );
    const details = response.BackupDetails;
    return toBackup({ ...details, TableName: tableName });
  }

  async function deleteBackup(backupArn: string): Promise<void> {
    await client().send(new DeleteBackupCommand({ BackupArn: backupArn }));
  }

  async function restoreFromBackup(backupArn: string, options: RestoreOptions): Promise<void> {
    await assertUsableKey(context, options.encryption);
    await restoring(options.targetTableName, () =>
      client().send(
        new RestoreTableFromBackupCommand({ BackupArn: backupArn, ...toRestoreOverrides(options) }),
      ),
    );
  }

  async function restoreToPointInTime(
    sourceTableName: string,
    input: PointInTimeRestoreInput,
  ): Promise<void> {
    await assertUsableKey(context, input.encryption);
    await restoring(input.targetTableName, () =>
      client().send(
        new RestoreTableToPointInTimeCommand({
          SourceTableName: sourceTableName,
          UseLatestRestorableTime: input.restoreDateTime === undefined,
          RestoreDateTime: input.restoreDateTime ? new Date(input.restoreDateTime) : undefined,
          ...toRestoreOverrides(input),
        }),
      ),
    );
  }

  async function updatePointInTimeRecovery(
    tableName: string,
    input: { enabled: boolean; recoveryPeriodInDays?: number },
  ): Promise<void> {
    await client().send(
      new UpdateContinuousBackupsCommand({
        TableName: tableName,
        PointInTimeRecoverySpecification: {
          PointInTimeRecoveryEnabled: input.enabled,
          RecoveryPeriodInDays: input.enabled ? input.recoveryPeriodInDays : undefined,
        },
      }),
    );
  }

  return {
    listBackups,
    getBackup,
    createBackup,
    deleteBackup,
    restoreFromBackup,
    restoreToPointInTime,
    updatePointInTimeRecovery,
  };
}

export type BackupsService = ReturnType<typeof createBackupsService>;
