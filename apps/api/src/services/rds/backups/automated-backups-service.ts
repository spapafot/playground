import {
  type DBClusterAutomatedBackup,
  type DBInstanceAutomatedBackup,
  DeleteDBClusterAutomatedBackupCommand,
  DeleteDBInstanceAutomatedBackupCommand,
  paginateDescribeDBClusterAutomatedBackups,
  paginateDescribeDBInstanceAutomatedBackups,
} from '@aws-sdk/client-rds';
import type { RdsContext } from '../rds-context.js';
import { toIsoString } from '../shared/rds-dtos.js';

// The emulator's maximum page size
const MAX_RECORDS = 100;

/**
 * A DB instance's or DB cluster's automated backups. Status `active` while the database runs
 * (the Current Region tab), `retained` after it was deleted with "Retain automated backups".
 */
export interface AutomatedBackupDto {
  kind: 'instance' | 'cluster';
  databaseId: string;
  /** DbiResourceId or DbClusterResourceId: the backup's key, kept after the database is gone. */
  resourceId: string;
  arn: string | null;
  databaseArn: string | null;
  status: string;
  engine: string;
  engineVersion: string | null;
  earliestRestorableTime: string | null;
  latestRestorableTime: string | null;
  availabilityZone: string | null;
  region: string | null;
  encrypted: boolean;
  backupRetentionPeriod: number | null;
  databaseCreateTime: string | null;
}

/**
 * There is no data from before the instance was created, so the window starts at the later of the
 * two. Up to release 1.0.1341 the emulator reported "now minus the retention period". It reports no
 * window in the first seconds of an instance.
 */
function earliestInstanceRestoreTime(backup: DBInstanceAutomatedBackup): Date | undefined {
  const reported = backup.RestoreWindow?.EarliestTime;
  const created = backup.InstanceCreateTime;
  if (!reported || !created) return reported ?? created;
  return reported.getTime() < created.getTime() ? created : reported;
}

export function toInstanceAutomatedBackupDto(
  backup: DBInstanceAutomatedBackup,
): AutomatedBackupDto {
  return {
    kind: 'instance',
    databaseId: backup.DBInstanceIdentifier ?? '',
    resourceId: backup.DbiResourceId ?? '',
    arn: backup.DBInstanceAutomatedBackupsArn ?? null,
    databaseArn: backup.DBInstanceArn ?? null,
    status: backup.Status ?? 'unknown',
    engine: backup.Engine ?? '',
    engineVersion: backup.EngineVersion ?? null,
    earliestRestorableTime: toIsoString(earliestInstanceRestoreTime(backup)),
    latestRestorableTime: toIsoString(backup.RestoreWindow?.LatestTime),
    availabilityZone: backup.AvailabilityZone ?? null,
    region: backup.Region ?? null,
    encrypted: backup.Encrypted ?? false,
    backupRetentionPeriod: backup.BackupRetentionPeriod ?? null,
    databaseCreateTime: toIsoString(backup.InstanceCreateTime),
  };
}

export function toClusterAutomatedBackupDto(backup: DBClusterAutomatedBackup): AutomatedBackupDto {
  return {
    kind: 'cluster',
    databaseId: backup.DBClusterIdentifier ?? '',
    resourceId: backup.DbClusterResourceId ?? '',
    arn: backup.DBClusterAutomatedBackupsArn ?? null,
    databaseArn: backup.DBClusterArn ?? null,
    status: backup.Status ?? 'unknown',
    engine: backup.Engine ?? '',
    engineVersion: backup.EngineVersion ?? null,
    earliestRestorableTime: toIsoString(backup.RestoreWindow?.EarliestTime),
    latestRestorableTime: toIsoString(backup.RestoreWindow?.LatestTime),
    availabilityZone: null,
    region: backup.Region ?? null,
    encrypted: backup.StorageEncrypted ?? false,
    backupRetentionPeriod: backup.BackupRetentionPeriod ?? null,
    databaseCreateTime: toIsoString(backup.ClusterCreateTime),
  };
}

/** Every instance and cluster automated backup, active and retained. */
export async function listAutomatedBackups(context: RdsContext): Promise<AutomatedBackupDto[]> {
  const backups: AutomatedBackupDto[] = [];
  const instancePages = paginateDescribeDBInstanceAutomatedBackups(
    { client: context.rds() },
    { MaxRecords: MAX_RECORDS },
  );
  for await (const page of instancePages) {
    for (const backup of page.DBInstanceAutomatedBackups ?? []) {
      backups.push(toInstanceAutomatedBackupDto(backup));
    }
  }
  const clusterPages = paginateDescribeDBClusterAutomatedBackups(
    { client: context.rds() },
    { MaxRecords: MAX_RECORDS },
  );
  for await (const page of clusterPages) {
    for (const backup of page.DBClusterAutomatedBackups ?? []) {
      backups.push(toClusterAutomatedBackupDto(backup));
    }
  }
  return backups;
}

/** Deletes a retained instance backup. Throws DBInstanceAutomatedBackupNotFoundFault (404). */
export async function deleteInstanceAutomatedBackup(
  context: RdsContext,
  resourceId: string,
): Promise<void> {
  await context
    .rds()
    .send(new DeleteDBInstanceAutomatedBackupCommand({ DbiResourceId: resourceId }));
}

/** Deletes a retained cluster backup. Throws DBClusterAutomatedBackupNotFoundFault (404). */
export async function deleteClusterAutomatedBackup(
  context: RdsContext,
  resourceId: string,
): Promise<void> {
  await context
    .rds()
    .send(new DeleteDBClusterAutomatedBackupCommand({ DbClusterResourceId: resourceId }));
}
