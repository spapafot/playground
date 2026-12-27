/**
 * The shapes the backups area's API answers (apps/api/src/services/rds/backups). Dates are ISO
 * strings; a missing value is null.
 */
import type { DatabaseKind } from '../rds-paths';
import type { Tag } from '../rds-types';

/** A DB snapshot (kind instance) or a DB cluster snapshot (kind cluster). */
export interface Snapshot {
  kind: DatabaseKind;
  id: string;
  arn: string;
  databaseId: string | null;
  status: string;
  percentProgress: number | null;
  snapshotType: string | null;
  engine: string;
  engineVersion: string | null;
  engineMode: string | null;
  licenseModel: string | null;
  createTime: string | null;
  databaseCreateTime: string | null;
  allocatedStorage: number | null;
  storageType: string | null;
  storageThroughput: number | null;
  iops: number | null;
  availabilityZone: string | null;
  availabilityZones: string[];
  vpcId: string | null;
  port: number | null;
  encrypted: boolean;
  kmsKeyId: string | null;
  masterUsername: string | null;
  optionGroupName: string | null;
  iamDatabaseAuthenticationEnabled: boolean;
  sourceSnapshot: string | null;
  resourceId: string | null;
  tags: Tag[];
}

export interface CopySnapshotInput {
  targetSnapshotId: string;
  copyTags: boolean;
  kmsKeyId?: string;
}

/** An engine version that a DB instance snapshot can be upgraded to. */
export interface UpgradeTarget {
  version: string;
  description: string | null;
  isMajorUpgrade: boolean;
}

export interface ExportTask {
  id: string;
  sourceArn: string;
  sourceType: string | null;
  /** STARTING, IN_PROGRESS, COMPLETE, CANCELING, CANCELED or FAILED. */
  status: string;
  percentProgress: number | null;
  s3Bucket: string;
  s3Prefix: string | null;
  iamRoleArn: string | null;
  kmsKeyId: string | null;
  exportOnly: string[];
  snapshotTime: string | null;
  taskStartTime: string | null;
  taskEndTime: string | null;
  failureCause: string | null;
  warningMessage: string | null;
}

export interface StartExportTaskInput {
  exportTaskId: string;
  sourceArn: string;
  s3Bucket: string;
  s3Prefix?: string;
  iamRoleArn: string;
  kmsKeyId: string;
  exportOnly?: string[];
}

/** An instance's or cluster's automated backups; `retained` once the database is deleted. */
export interface AutomatedBackup {
  kind: DatabaseKind;
  databaseId: string;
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

/** What names one backup: the resource ID stays after its database is gone. */
export type AutomatedBackupRef = Pick<AutomatedBackup, 'kind' | 'resourceId'>;

export interface KmsKey {
  id: string;
  arn: string;
  aliases: string[];
  description: string | null;
  /** AWS for AWS managed keys such as aws/rds, CUSTOMER for the account's own. */
  keyManager: string | null;
  createdAt: string | null;
}

export interface CreateKmsKeyInput {
  alias?: string;
  description?: string;
}
