import type { DbCluster, DbInstance, EngineVersion, ServedEngine } from '../rds-types';
import type {
  ClusterSettingsRequest,
  CreateInstanceRequest,
  InstanceSettingsRequest,
  ReadReplicaRequest,
  RestoreInstanceRequest,
} from './create-types';
import {
  classFilterOf,
  connectivityRequest,
  type DatabaseForm,
  exportableLogExports,
  formFromCluster,
  formFromInstance,
  initialCreateForm,
  monitoringRequest,
  serverlessScaling,
  type StorageLimits,
  storageRequest,
  writerRequest,
} from './database-form';
import type { ClusterSnapshotSource, InstanceSnapshotSource } from './create-types';
import { toBackupWindow } from './create-rules';

/**
 * The forms and requests of Create read replica, Add reader and the restores. Each starts from
 * the source database or snapshot, with the identifier left for the user to type.
 */

function optional(value: string): string | undefined {
  return value === '' ? undefined : value;
}

function toTags(form: DatabaseForm) {
  return form.tags.map((tag) => ({ key: tag.key.trim(), value: tag.value }));
}

/** The settings of a new instance made from a source (replica, restores). */
export function newInstanceSettings(
  form: DatabaseForm,
  version: EngineVersion | undefined,
  limits: StorageLimits | null,
): InstanceSettingsRequest {
  return {
    instanceClass: form.instanceClass,
    multiAZ: form.deployment === 'multi-az-instance',
    ...storageRequest(form, limits),
    ...connectivityRequest(form),
    iamDatabaseAuthentication: form.iamAuthentication,
    parameterGroupName: optional(form.parameterGroupName),
    optionGroupName: optional(form.optionGroupName),
    logExports: exportableLogExports(form, version),
    autoMinorVersionUpgrade: form.autoMinorVersionUpgrade,
    deletionProtection: form.deletionProtection,
    copyTagsToSnapshot: form.copyTagsToSnapshot,
    tags: toTags(form),
  };
}

export function toReadReplicaRequest(
  form: DatabaseForm,
  version: EngineVersion | undefined,
  limits: StorageLimits | null,
): ReadReplicaRequest {
  // A replica in the source's Region keeps the source's subnet group; RDS refuses another one
  return {
    ...newInstanceSettings(form, version, limits),
    subnetGroupName: undefined,
    id: form.identifier.trim(),
    monitoring: monitoringRequest(form),
  };
}

export function toRestoreInstanceRequest(
  form: DatabaseForm,
  version: EngineVersion | undefined,
  limits: StorageLimits | null,
  restoreTime: string | undefined,
): RestoreInstanceRequest {
  return {
    ...newInstanceSettings(form, version, limits),
    id: form.identifier.trim(),
    restoreTime,
    backupRetentionPeriod: form.backupEnabled ? form.backupRetention : 0,
    preferredBackupWindow: form.backupEnabled ? toBackupWindow(form.backupWindow) : undefined,
  };
}

/** A restored cluster's settings and its writer. */
export function toRestoreClusterSettings(
  form: DatabaseForm,
  version: EngineVersion | undefined,
): ClusterSettingsRequest {
  return {
    serverlessV2Scaling: serverlessScaling(form),
    writer: writerRequest(form),
    storageType: form.auroraStorageType,
    subnetGroupName: optional(form.subnetGroupName),
    vpcSecurityGroupIds: form.securityGroupIds.length > 0 ? form.securityGroupIds : undefined,
    port: Number(form.port),
    iamDatabaseAuthentication: form.iamAuthentication,
    clusterParameterGroupName: optional(form.clusterParameterGroupName),
    copyTagsToSnapshot: form.copyTagsToSnapshot,
    logExports: exportableLogExports(form, version),
    deletionProtection: form.deletionProtection,
    backupRetentionPeriod: form.backupRetention,
    preferredBackupWindow: toBackupWindow(form.backupWindow),
    tags: toTags(form),
  };
}

/** Add reader: a new member of the cluster, which brings the credentials and storage. */
export function toAddReaderRequest(form: DatabaseForm, cluster: DbCluster): CreateInstanceRequest {
  return {
    id: form.identifier.trim(),
    engine: cluster.engine as ServedEngine,
    clusterId: cluster.id,
    instanceClass: form.scalability === 'serverless' ? 'db.serverless' : form.instanceClass,
    availabilityZone: form.availabilityZone ?? undefined,
    publiclyAccessible: form.publiclyAccessible,
    parameterGroupName: optional(form.parameterGroupName),
    promotionTier: form.failoverPriority === '' ? undefined : Number(form.failoverPriority),
    autoMinorVersionUpgrade: form.autoMinorVersionUpgrade,
    monitoring: monitoringRequest(form),
  };
}

/**
 * A new database from an instance: its settings, an empty identifier and no tags. The source's
 * security groups are not carried over: its default group is the emulator's own, which the
 * restores refuse ("Invalid security group"), so none chosen keeps RDS's default.
 */
export function formFromSourceInstance(instance: DbInstance): DatabaseForm {
  return {
    ...formFromInstance(instance),
    identifier: '',
    securityGroupIds: [],
    deletionProtection: false,
    tags: [],
  };
}

export function formFromSourceCluster(
  cluster: DbCluster,
  writer: DbInstance | undefined,
): DatabaseForm {
  return {
    ...formFromCluster(cluster, writer),
    identifier: '',
    securityGroupIds: [],
    deletionProtection: false,
  };
}

export function formFromInstanceSnapshot(snapshot: InstanceSnapshotSource): DatabaseForm {
  const engine = snapshot.engine as ServedEngine;
  const base = initialCreateForm(engine);
  return {
    ...base,
    engine,
    engineVersion: snapshot.engineVersion,
    identifier: '',
    deployment: 'single-az',
    classFilter: 'burstable',
    instanceClass: '',
    storageType: snapshot.storageType ?? 'gp3',
    allocatedStorage: String(snapshot.allocatedStorage ?? ''),
    iops: snapshot.iops === null ? '' : String(snapshot.iops),
    storageAutoscaling: false,
    optionGroupName: snapshot.optionGroupName ?? '',
    monitoringMode: 'standard',
    performanceInsights: false,
    deletionProtection: false,
  };
}

/** The Aurora cluster that a DB instance snapshot becomes. */
export function formFromMigratedSnapshot(
  engine: ServedEngine,
  engineVersion: string,
): DatabaseForm {
  return {
    ...initialCreateForm(engine),
    engineVersion,
    identifier: '',
    createAuroraReplica: false,
    classFilter: classFilterOf('db.r7g.large', engine),
    auroraStorageType: 'aurora',
    monitoringMode: 'standard',
    performanceInsights: false,
    deletionProtection: false,
  };
}

export function formFromClusterSnapshot(snapshot: ClusterSnapshotSource): DatabaseForm {
  return {
    ...formFromMigratedSnapshot(snapshot.engine as ServedEngine, snapshot.engineVersion),
    scalability: 'serverless',
    auroraStorageType: snapshot.storageType === 'aurora-iopt1' ? 'aurora-iopt1' : 'aurora',
  };
}
