import type {
  CreateDBInstanceMessage,
  ModifyDBClusterMessage,
  ModifyDBInstanceMessage,
  Tag,
} from '@aws-sdk/client-rds';
import type { TagDto } from '../shared/rds-dtos.js';
import type { LoadedDatabase } from './modify-units.js';

/**
 * The request shapes of the create area's routes (camelCase, validated in routes.ts) and their
 * mapping to the RDS parameters. Undefined members are left out of the request, so the
 * emulator's defaults apply.
 */

export interface MonitoringInput {
  databaseInsightsMode?: 'standard' | 'advanced';
  performanceInsights?: boolean;
  /** Days: 7, a multiple of 31 up to 23 months, or 731. */
  performanceInsightsRetentionPeriod?: number;
  performanceInsightsKmsKeyId?: string;
}

export interface MasterCredentialsInput {
  masterUsername?: string;
  masterPassword?: string;
  /** RDS keeps the password in a Secrets Manager secret it creates (`rds!db-<uuid>`). */
  manageMasterPassword?: boolean;
  masterUserSecretKmsKeyId?: string;
}

/** The settings a new DB instance shares across create, read replica and the restores. */
export interface InstanceSettingsInput {
  instanceClass?: string;
  availabilityZone?: string;
  multiAZ?: boolean;
  storageType?: string;
  allocatedStorage?: number;
  iops?: number;
  storageThroughput?: number;
  maxAllocatedStorage?: number;
  subnetGroupName?: string;
  publiclyAccessible?: boolean;
  vpcSecurityGroupIds?: string[];
  port?: number;
  caCertificateIdentifier?: string;
  iamDatabaseAuthentication?: boolean;
  parameterGroupName?: string;
  optionGroupName?: string;
  logExports?: string[];
  autoMinorVersionUpgrade?: boolean;
  deletionProtection?: boolean;
  copyTagsToSnapshot?: boolean;
  tags?: TagDto[];
}

export interface BackupInput {
  backupRetentionPeriod?: number;
  preferredBackupWindow?: string;
}

export interface CreateInstanceInput
  extends InstanceSettingsInput, MasterCredentialsInput, BackupInput {
  id: string;
  engine: string;
  engineVersion?: string;
  /** Adds the instance to this Aurora cluster (Add reader); most settings then come from it. */
  clusterId?: string;
  promotionTier?: number;
  databaseName?: string;
  storageEncrypted?: boolean;
  kmsKeyId?: string;
  preferredMaintenanceWindow?: string;
  monitoring?: MonitoringInput;
}

export interface ServerlessV2ScalingInput {
  minCapacity: number;
  maxCapacity: number;
}

/** The writer (and optional Aurora Replica) a cluster create or restore adds. */
export interface ClusterInstanceInput {
  instanceClass: string;
  availabilityZone?: string;
  publiclyAccessible?: boolean;
  parameterGroupName?: string;
  promotionTier?: number;
  caCertificateIdentifier?: string;
  autoMinorVersionUpgrade?: boolean;
}

export interface CreateClusterInput extends MasterCredentialsInput, BackupInput {
  id: string;
  engine: 'aurora-mysql' | 'aurora-postgresql';
  engineVersion?: string;
  storageType?: 'aurora' | 'aurora-iopt1';
  serverlessV2Scaling?: ServerlessV2ScalingInput;
  writer: ClusterInstanceInput;
  /** "Create an Aurora Replica or Reader node in a different AZ". */
  createReplica?: boolean;
  subnetGroupName?: string;
  vpcSecurityGroupIds?: string[];
  port?: number;
  enableHttpEndpoint?: boolean;
  iamDatabaseAuthentication?: boolean;
  databaseName?: string;
  clusterParameterGroupName?: string;
  copyTagsToSnapshot?: boolean;
  storageEncrypted?: boolean;
  kmsKeyId?: string;
  logExports?: string[];
  preferredMaintenanceWindow?: string;
  deletionProtection?: boolean;
  monitoring?: MonitoringInput;
  tags?: TagDto[];
}

export interface LogExportsChange {
  enable: string[];
  disable: string[];
}

/** Only the members that change are sent; the web builds them from the summary step. */
export interface ModifyInstanceInput extends MasterCredentialsInput, BackupInput {
  loaded?: LoadedDatabase;
  applyImmediately: boolean;
  newId?: string;
  engineVersion?: string;
  instanceClass?: string;
  multiAZ?: boolean;
  storageType?: string;
  allocatedStorage?: number;
  iops?: number;
  storageThroughput?: number;
  maxAllocatedStorage?: number;
  subnetGroupName?: string;
  vpcSecurityGroupIds?: string[];
  publiclyAccessible?: boolean;
  caCertificateIdentifier?: string;
  port?: number;
  iamDatabaseAuthentication?: boolean;
  parameterGroupName?: string;
  optionGroupName?: string;
  copyTagsToSnapshot?: boolean;
  logExports?: LogExportsChange;
  autoMinorVersionUpgrade?: boolean;
  preferredMaintenanceWindow?: string;
  deletionProtection?: boolean;
  monitoring?: MonitoringInput;
}

export interface ModifyClusterInput extends BackupInput {
  loaded?: LoadedDatabase;
  applyImmediately: boolean;
  newId?: string;
  engineVersion?: string;
  masterPassword?: string;
  manageMasterPassword?: boolean;
  masterUserSecretKmsKeyId?: string;
  storageType?: 'aurora' | 'aurora-iopt1';
  /** RDS keeps the end of the range that is left out. */
  serverlessV2Scaling?: Partial<ServerlessV2ScalingInput>;
  vpcSecurityGroupIds?: string[];
  port?: number;
  enableHttpEndpoint?: boolean;
  iamDatabaseAuthentication?: boolean;
  clusterParameterGroupName?: string;
  copyTagsToSnapshot?: boolean;
  logExports?: LogExportsChange;
  preferredMaintenanceWindow?: string;
  deletionProtection?: boolean;
  monitoring?: MonitoringInput;
}

export interface ReadReplicaInput extends InstanceSettingsInput {
  id: string;
  monitoring?: MonitoringInput;
}

/** Latest restorable time when `restoreTime` is left out. */
export interface PointInTimeInput {
  restoreTime?: string;
}

export interface RestoreInstanceInput extends InstanceSettingsInput, BackupInput, PointInTimeInput {
  id: string;
}

export interface RestoreClusterInput extends BackupInput, PointInTimeInput {
  id: string;
  serverlessV2Scaling?: ServerlessV2ScalingInput;
  writer: ClusterInstanceInput;
  storageType?: 'aurora' | 'aurora-iopt1';
  subnetGroupName?: string;
  vpcSecurityGroupIds?: string[];
  port?: number;
  iamDatabaseAuthentication?: boolean;
  clusterParameterGroupName?: string;
  copyTagsToSnapshot?: boolean;
  logExports?: string[];
  deletionProtection?: boolean;
  tags?: TagDto[];
}

/** A DB instance snapshot that becomes an Aurora cluster. */
export interface MigrateSnapshotInput extends RestoreClusterInput {
  engineVersion: string;
  /** Left out, the cluster keeps the encryption of the snapshot. */
  kmsKeyId?: string;
}

export function toRdsTags(tags: TagDto[] | undefined): Tag[] | undefined {
  if (!tags || tags.length === 0) return undefined;
  return tags.map((tag) => ({ Key: tag.key, Value: tag.value }));
}

function nonEmpty<Item>(items: Item[] | undefined): Item[] | undefined {
  return items && items.length > 0 ? items : undefined;
}

/** The Performance Insights members CreateDBInstance, the replica and ModifyDB* share. */
export function monitoringParams(monitoring: MonitoringInput | undefined) {
  if (!monitoring) return {};
  const isOff = monitoring.performanceInsights === false;
  return {
    DatabaseInsightsMode: monitoring.databaseInsightsMode,
    EnablePerformanceInsights: monitoring.performanceInsights,
    PerformanceInsightsRetentionPeriod: isOff
      ? undefined
      : monitoring.performanceInsightsRetentionPeriod,
    PerformanceInsightsKMSKeyId: isOff ? undefined : monitoring.performanceInsightsKmsKeyId,
  };
}

type InstanceSettingsParams = Pick<
  CreateDBInstanceMessage,
  | 'DBInstanceClass'
  | 'AvailabilityZone'
  | 'MultiAZ'
  | 'StorageType'
  | 'AllocatedStorage'
  | 'Iops'
  | 'StorageThroughput'
  | 'MaxAllocatedStorage'
  | 'DBSubnetGroupName'
  | 'PubliclyAccessible'
  | 'VpcSecurityGroupIds'
  | 'Port'
  | 'CACertificateIdentifier'
  | 'EnableIAMDatabaseAuthentication'
  | 'DBParameterGroupName'
  | 'OptionGroupName'
  | 'EnableCloudwatchLogsExports'
  | 'AutoMinorVersionUpgrade'
  | 'DeletionProtection'
  | 'CopyTagsToSnapshot'
  | 'Tags'
>;

/** Members of CreateDBInstance that CreateDBInstanceReadReplica and the restores share. */
export function instanceSettingsParams(settings: InstanceSettingsInput): InstanceSettingsParams {
  return {
    DBInstanceClass: settings.instanceClass,
    AvailabilityZone: settings.availabilityZone,
    MultiAZ: settings.multiAZ,
    StorageType: settings.storageType,
    AllocatedStorage: settings.allocatedStorage,
    Iops: settings.iops,
    StorageThroughput: settings.storageThroughput,
    MaxAllocatedStorage: settings.maxAllocatedStorage,
    DBSubnetGroupName: settings.subnetGroupName,
    PubliclyAccessible: settings.publiclyAccessible,
    VpcSecurityGroupIds: nonEmpty(settings.vpcSecurityGroupIds),
    Port: settings.port,
    CACertificateIdentifier: settings.caCertificateIdentifier,
    EnableIAMDatabaseAuthentication: settings.iamDatabaseAuthentication,
    DBParameterGroupName: settings.parameterGroupName,
    OptionGroupName: settings.optionGroupName,
    EnableCloudwatchLogsExports: nonEmpty(settings.logExports),
    AutoMinorVersionUpgrade: settings.autoMinorVersionUpgrade,
    DeletionProtection: settings.deletionProtection,
    CopyTagsToSnapshot: settings.copyTagsToSnapshot,
    Tags: toRdsTags(settings.tags),
  };
}

export function masterCredentialsParams(credentials: MasterCredentialsInput) {
  return {
    MasterUsername: credentials.masterUsername,
    // RDS refuses a password together with ManageMasterUserPassword
    MasterUserPassword: credentials.manageMasterPassword ? undefined : credentials.masterPassword,
    ManageMasterUserPassword: credentials.manageMasterPassword || undefined,
    MasterUserSecretKmsKeyId: credentials.manageMasterPassword
      ? credentials.masterUserSecretKmsKeyId
      : undefined,
  };
}

export function createInstanceParams(input: CreateInstanceInput): CreateDBInstanceMessage {
  const isClusterMember = input.clusterId !== undefined;
  return {
    ...instanceSettingsParams(input),
    // An Aurora member takes its storage, credentials, backups and encryption from the cluster
    ...(isClusterMember
      ? {}
      : {
          ...masterCredentialsParams(input),
          DBName: input.databaseName,
          BackupRetentionPeriod: input.backupRetentionPeriod,
          PreferredBackupWindow: input.preferredBackupWindow,
          StorageEncrypted: input.storageEncrypted,
          KmsKeyId: input.storageEncrypted ? input.kmsKeyId : undefined,
        }),
    ...monitoringParams(input.monitoring),
    DBInstanceIdentifier: input.id,
    Engine: input.engine,
    EngineVersion: isClusterMember ? undefined : input.engineVersion,
    DBClusterIdentifier: input.clusterId,
    PromotionTier: input.promotionTier,
    PreferredMaintenanceWindow: input.preferredMaintenanceWindow,
  };
}

export function scalingParams(scaling: Partial<ServerlessV2ScalingInput> | undefined) {
  return scaling
    ? { MinCapacity: scaling.minCapacity, MaxCapacity: scaling.maxCapacity }
    : undefined;
}

function logExportsConfiguration(change: LogExportsChange | undefined) {
  if (!change || (change.enable.length === 0 && change.disable.length === 0)) return undefined;
  return { EnableLogTypes: change.enable, DisableLogTypes: change.disable };
}

export function modifyInstanceParams(
  id: string,
  input: ModifyInstanceInput,
): ModifyDBInstanceMessage {
  return {
    DBInstanceIdentifier: id,
    ApplyImmediately: input.applyImmediately,
    NewDBInstanceIdentifier: input.newId,
    EngineVersion: input.engineVersion,
    AllowMajorVersionUpgrade: input.engineVersion ? true : undefined,
    DBInstanceClass: input.instanceClass,
    MasterUserPassword: input.manageMasterPassword ? undefined : input.masterPassword,
    ManageMasterUserPassword: input.manageMasterPassword,
    MasterUserSecretKmsKeyId: input.manageMasterPassword
      ? input.masterUserSecretKmsKeyId
      : undefined,
    MultiAZ: input.multiAZ,
    StorageType: input.storageType,
    AllocatedStorage: input.allocatedStorage,
    Iops: input.iops,
    StorageThroughput: input.storageThroughput,
    MaxAllocatedStorage: input.maxAllocatedStorage,
    DBSubnetGroupName: input.subnetGroupName,
    VpcSecurityGroupIds: input.vpcSecurityGroupIds,
    PubliclyAccessible: input.publiclyAccessible,
    CACertificateIdentifier: input.caCertificateIdentifier,
    DBPortNumber: input.port,
    EnableIAMDatabaseAuthentication: input.iamDatabaseAuthentication,
    DBParameterGroupName: input.parameterGroupName,
    OptionGroupName: input.optionGroupName,
    BackupRetentionPeriod: input.backupRetentionPeriod,
    PreferredBackupWindow: input.preferredBackupWindow,
    CopyTagsToSnapshot: input.copyTagsToSnapshot,
    CloudwatchLogsExportConfiguration: logExportsConfiguration(input.logExports),
    AutoMinorVersionUpgrade: input.autoMinorVersionUpgrade,
    PreferredMaintenanceWindow: input.preferredMaintenanceWindow,
    DeletionProtection: input.deletionProtection,
    ...monitoringParams(input.monitoring),
  };
}

export function modifyClusterParams(id: string, input: ModifyClusterInput): ModifyDBClusterMessage {
  return {
    DBClusterIdentifier: id,
    ApplyImmediately: input.applyImmediately,
    NewDBClusterIdentifier: input.newId,
    EngineVersion: input.engineVersion,
    AllowMajorVersionUpgrade: input.engineVersion ? true : undefined,
    MasterUserPassword: input.manageMasterPassword ? undefined : input.masterPassword,
    ManageMasterUserPassword: input.manageMasterPassword,
    MasterUserSecretKmsKeyId: input.manageMasterPassword
      ? input.masterUserSecretKmsKeyId
      : undefined,
    StorageType: input.storageType,
    ServerlessV2ScalingConfiguration: scalingParams(input.serverlessV2Scaling),
    VpcSecurityGroupIds: input.vpcSecurityGroupIds,
    Port: input.port,
    EnableHttpEndpoint: input.enableHttpEndpoint,
    EnableIAMDatabaseAuthentication: input.iamDatabaseAuthentication,
    DBClusterParameterGroupName: input.clusterParameterGroupName,
    BackupRetentionPeriod: input.backupRetentionPeriod,
    PreferredBackupWindow: input.preferredBackupWindow,
    CopyTagsToSnapshot: input.copyTagsToSnapshot,
    CloudwatchLogsExportConfiguration: logExportsConfiguration(input.logExports),
    PreferredMaintenanceWindow: input.preferredMaintenanceWindow,
    DeletionProtection: input.deletionProtection,
    ...monitoringParams(input.monitoring),
  };
}
