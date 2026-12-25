import {
  CopyDBClusterSnapshotCommand,
  CopyDBSnapshotCommand,
  CreateDBClusterSnapshotCommand,
  CreateDBSnapshotCommand,
  type DBClusterSnapshot,
  type DBSnapshot,
  DeleteDBClusterSnapshotCommand,
  DeleteDBSnapshotCommand,
  DescribeDBClusterSnapshotsCommand,
  DescribeDBEngineVersionsCommand,
  DescribeDBSnapshotsCommand,
  ModifyDBSnapshotCommand,
  paginateDescribeDBClusterSnapshots,
  paginateDescribeDBSnapshots,
} from '@aws-sdk/client-rds';
import type { RdsContext } from '../rds-context.js';
import { type TagDto, toIsoString, toTagDtos } from '../shared/rds-dtos.js';

// The emulator's maximum page size
const MAX_RECORDS = 100;
// The Snapshots page lists the manual snapshots; the emulator keeps no automated ones
const MANUAL_SNAPSHOT_TYPE = 'manual';

export type SnapshotKind = 'instance' | 'cluster';

/** A DB snapshot or a DB cluster snapshot, in one shape so the Manual tab lists both. */
export interface SnapshotDto {
  kind: SnapshotKind;
  id: string;
  arn: string;
  /** The DB instance or DB cluster it was taken of; kept after that database is deleted. */
  databaseId: string | null;
  status: string;
  percentProgress: number | null;
  snapshotType: string | null;
  engine: string;
  engineVersion: string | null;
  engineMode: string | null;
  licenseModel: string | null;
  createTime: string | null;
  /** When the source instance or cluster was created. */
  databaseCreateTime: string | null;
  /** GiB; cluster snapshots record none. */
  allocatedStorage: number | null;
  storageType: string | null;
  storageThroughput: number | null;
  iops: number | null;
  availabilityZone: string | null;
  availabilityZones: string[];
  vpcId: string | null;
  /** The port the database was created with; cluster snapshots record 0, shown as none. */
  port: number | null;
  encrypted: boolean;
  kmsKeyId: string | null;
  masterUsername: string | null;
  optionGroupName: string | null;
  iamDatabaseAuthenticationEnabled: boolean;
  /** The snapshot a copy was made from, when the emulator records it (cluster copies). */
  sourceSnapshot: string | null;
  /** DbiResourceId or DbClusterResourceId of the source database. */
  resourceId: string | null;
  tags: TagDto[];
}

function positiveOrNull(value: number | undefined): number | null {
  return value === undefined || value === 0 ? null : value;
}

export function toInstanceSnapshotDto(snapshot: DBSnapshot): SnapshotDto {
  return {
    kind: 'instance',
    id: snapshot.DBSnapshotIdentifier ?? '',
    arn: snapshot.DBSnapshotArn ?? '',
    databaseId: snapshot.DBInstanceIdentifier ?? null,
    status: snapshot.Status ?? 'unknown',
    percentProgress: snapshot.PercentProgress ?? null,
    snapshotType: snapshot.SnapshotType ?? null,
    engine: snapshot.Engine ?? '',
    engineVersion: snapshot.EngineVersion ?? null,
    engineMode: null,
    licenseModel: snapshot.LicenseModel ?? null,
    createTime: toIsoString(snapshot.SnapshotCreateTime),
    databaseCreateTime: toIsoString(snapshot.InstanceCreateTime),
    allocatedStorage: positiveOrNull(snapshot.AllocatedStorage),
    storageType: snapshot.StorageType ?? null,
    storageThroughput: positiveOrNull(snapshot.StorageThroughput),
    iops: positiveOrNull(snapshot.Iops),
    availabilityZone: snapshot.AvailabilityZone ?? null,
    availabilityZones: [],
    vpcId: snapshot.VpcId ?? null,
    port: positiveOrNull(snapshot.Port),
    encrypted: snapshot.Encrypted ?? false,
    kmsKeyId: snapshot.KmsKeyId ?? null,
    masterUsername: snapshot.MasterUsername ?? null,
    optionGroupName: snapshot.OptionGroupName ?? null,
    iamDatabaseAuthenticationEnabled: snapshot.IAMDatabaseAuthenticationEnabled ?? false,
    sourceSnapshot: snapshot.SourceDBSnapshotIdentifier ?? null,
    resourceId: snapshot.DbiResourceId ?? null,
    tags: toTagDtos(snapshot.TagList),
  };
}

export function toClusterSnapshotDto(snapshot: DBClusterSnapshot): SnapshotDto {
  return {
    kind: 'cluster',
    id: snapshot.DBClusterSnapshotIdentifier ?? '',
    arn: snapshot.DBClusterSnapshotArn ?? '',
    databaseId: snapshot.DBClusterIdentifier ?? null,
    status: snapshot.Status ?? 'unknown',
    percentProgress: snapshot.PercentProgress ?? null,
    snapshotType: snapshot.SnapshotType ?? null,
    engine: snapshot.Engine ?? '',
    engineVersion: snapshot.EngineVersion ?? null,
    engineMode: snapshot.EngineMode ?? null,
    licenseModel: snapshot.LicenseModel ?? null,
    createTime: toIsoString(snapshot.SnapshotCreateTime),
    databaseCreateTime: toIsoString(snapshot.ClusterCreateTime),
    // Aurora storage grows with the data; the emulator reports 1 while creating, then 0
    allocatedStorage: null,
    storageType: snapshot.StorageType ?? null,
    storageThroughput: positiveOrNull(snapshot.StorageThroughput),
    iops: null,
    availabilityZone: null,
    availabilityZones: snapshot.AvailabilityZones ?? [],
    vpcId: snapshot.VpcId ?? null,
    port: positiveOrNull(snapshot.Port),
    encrypted: snapshot.StorageEncrypted ?? false,
    kmsKeyId: snapshot.KmsKeyId ?? null,
    masterUsername: snapshot.MasterUsername ?? null,
    optionGroupName: null,
    iamDatabaseAuthenticationEnabled: snapshot.IAMDatabaseAuthenticationEnabled ?? false,
    sourceSnapshot: snapshot.SourceDBClusterSnapshotArn ?? null,
    resourceId: snapshot.DbClusterResourceId ?? null,
    tags: toTagDtos(snapshot.TagList),
  };
}

export async function listInstanceSnapshots(context: RdsContext): Promise<SnapshotDto[]> {
  const snapshots: SnapshotDto[] = [];
  const pages = paginateDescribeDBSnapshots(
    { client: context.rds() },
    { SnapshotType: MANUAL_SNAPSHOT_TYPE, MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) {
    for (const snapshot of page.DBSnapshots ?? []) snapshots.push(toInstanceSnapshotDto(snapshot));
  }
  return snapshots;
}

export async function listClusterSnapshots(context: RdsContext): Promise<SnapshotDto[]> {
  const snapshots: SnapshotDto[] = [];
  const pages = paginateDescribeDBClusterSnapshots(
    { client: context.rds() },
    { SnapshotType: MANUAL_SNAPSHOT_TYPE, MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) {
    for (const snapshot of page.DBClusterSnapshots ?? []) {
      snapshots.push(toClusterSnapshotDto(snapshot));
    }
  }
  return snapshots;
}

/** Throws DBSnapshotNotFoundFault (404) for a missing snapshot. */
export async function getInstanceSnapshot(context: RdsContext, id: string): Promise<SnapshotDto> {
  const result = await context
    .rds()
    .send(new DescribeDBSnapshotsCommand({ DBSnapshotIdentifier: id }));
  const snapshot = result.DBSnapshots?.[0];
  if (!snapshot) throw notFound('DBSnapshotNotFoundFault', `DBSnapshot ${id} not found.`);
  return toInstanceSnapshotDto(snapshot);
}

/** Throws DBClusterSnapshotNotFoundFault (404) for a missing snapshot. */
export async function getClusterSnapshot(context: RdsContext, id: string): Promise<SnapshotDto> {
  const result = await context
    .rds()
    .send(new DescribeDBClusterSnapshotsCommand({ DBClusterSnapshotIdentifier: id }));
  const snapshot = result.DBClusterSnapshots?.[0];
  if (!snapshot) {
    throw notFound('DBClusterSnapshotNotFoundFault', `DBClusterSnapshot ${id} not found.`);
  }
  return toClusterSnapshotDto(snapshot);
}

export async function createInstanceSnapshot(
  context: RdsContext,
  input: { snapshotId: string; instanceId: string },
): Promise<SnapshotDto> {
  const result = await context.rds().send(
    new CreateDBSnapshotCommand({
      DBSnapshotIdentifier: input.snapshotId,
      DBInstanceIdentifier: input.instanceId,
    }),
  );
  return toInstanceSnapshotDto(result.DBSnapshot ?? {});
}

export async function createClusterSnapshot(
  context: RdsContext,
  input: { snapshotId: string; clusterId: string },
): Promise<SnapshotDto> {
  const result = await context.rds().send(
    new CreateDBClusterSnapshotCommand({
      DBClusterSnapshotIdentifier: input.snapshotId,
      DBClusterIdentifier: input.clusterId,
    }),
  );
  return toClusterSnapshotDto(result.DBClusterSnapshot ?? {});
}

export interface CopySnapshotInput {
  targetSnapshotId: string;
  copyTags: boolean;
  /** Encrypts the copy with this key; an encrypted source's copy stays encrypted without it. */
  kmsKeyId?: string;
}

export async function copyInstanceSnapshot(
  context: RdsContext,
  sourceId: string,
  input: CopySnapshotInput,
): Promise<SnapshotDto> {
  const result = await context.rds().send(
    new CopyDBSnapshotCommand({
      SourceDBSnapshotIdentifier: sourceId,
      TargetDBSnapshotIdentifier: input.targetSnapshotId,
      CopyTags: input.copyTags,
      KmsKeyId: input.kmsKeyId,
    }),
  );
  return toInstanceSnapshotDto(result.DBSnapshot ?? {});
}

export async function copyClusterSnapshot(
  context: RdsContext,
  sourceId: string,
  input: CopySnapshotInput,
): Promise<SnapshotDto> {
  const result = await context.rds().send(
    new CopyDBClusterSnapshotCommand({
      SourceDBClusterSnapshotIdentifier: sourceId,
      TargetDBClusterSnapshotIdentifier: input.targetSnapshotId,
      CopyTags: input.copyTags,
      KmsKeyId: input.kmsKeyId,
    }),
  );
  return toClusterSnapshotDto(result.DBClusterSnapshot ?? {});
}

export interface UpgradeTargetDto {
  version: string;
  description: string | null;
  isMajorUpgrade: boolean;
}

/** The engine versions a DB snapshot can be upgraded to, oldest first; none for the newest. */
export async function listUpgradeTargets(
  context: RdsContext,
  id: string,
): Promise<UpgradeTargetDto[]> {
  const { engine, engineVersion } = await getInstanceSnapshot(context, id);
  if (!engineVersion) return [];
  const result = await context
    .rds()
    .send(new DescribeDBEngineVersionsCommand({ Engine: engine, EngineVersion: engineVersion }));
  return (result.DBEngineVersions?.[0]?.ValidUpgradeTarget ?? []).map((target) => ({
    version: target.EngineVersion ?? '',
    description: target.Description ?? null,
    isMajorUpgrade: target.IsMajorVersionUpgrade ?? false,
  }));
}

/** Changes the snapshot itself; RDS refuses an older version and an automated snapshot. */
export async function upgradeInstanceSnapshot(
  context: RdsContext,
  id: string,
  engineVersion: string,
): Promise<SnapshotDto> {
  const result = await context
    .rds()
    .send(new ModifyDBSnapshotCommand({ DBSnapshotIdentifier: id, EngineVersion: engineVersion }));
  return toInstanceSnapshotDto(result.DBSnapshot ?? {});
}

export async function deleteInstanceSnapshot(context: RdsContext, id: string): Promise<void> {
  await context.rds().send(new DeleteDBSnapshotCommand({ DBSnapshotIdentifier: id }));
}

export async function deleteClusterSnapshot(context: RdsContext, id: string): Promise<void> {
  await context.rds().send(new DeleteDBClusterSnapshotCommand({ DBClusterSnapshotIdentifier: id }));
}

/** An error the global handler maps to 404, for a describe call that answers no item. */
function notFound(name: string, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 404 } });
}
