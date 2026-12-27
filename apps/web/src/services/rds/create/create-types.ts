/**
 * The shapes the create area's routes answer and accept
 * (apps/api/src/services/rds/create/create-options-service.ts and create-params.ts).
 */
import type { DbCluster, DbInstance, ServedEngine, Tag } from '../rds-types';

export interface SubnetGroupOption {
  name: string;
  description: string | null;
  vpcId: string | null;
  status: string | null;
  availabilityZones: string[];
  subnetIds: string[];
}

export interface ParameterGroupOption {
  name: string;
  family: string;
  description: string | null;
  isDefault: boolean;
}

export interface OptionGroupOption {
  name: string;
  description: string | null;
  isDefault: boolean;
}

export interface KmsKeyOption {
  keyId: string;
  arn: string;
  /** Without the "alias/" prefix ("aws/rds"). */
  aliases: string[];
  description: string | null;
  /** AWS for AWS managed keys, CUSTOMER otherwise. */
  keyManager: string | null;
}

export interface CertificateOption {
  id: string;
  type: string | null;
  validTill: string | null;
  isDefault: boolean;
}

export interface StorageOption {
  storageType: string;
  minStorage: number | null;
  maxStorage: number | null;
  supportsIops: boolean;
  minIops: number | null;
  maxIops: number | null;
  minIopsPerGib: number | null;
  maxIopsPerGib: number | null;
  supportsThroughput: boolean;
  minThroughput: number | null;
  maxThroughput: number | null;
  maxThroughputPerIops: number | null;
  supportsStorageAutoscaling: boolean;
}

export interface ValueRange {
  from: number | null;
  to: number | null;
  step: number | null;
}

export interface ValidStorage {
  storageType: string;
  sizeRanges: ValueRange[];
  iopsRanges: ValueRange[];
  iopsToStorageRatio: { from: number | null; to: number | null } | null;
  throughputRanges: ValueRange[];
  supportsStorageAutoscaling: boolean;
}

export interface InstanceSnapshotSource {
  id: string;
  arn: string;
  instanceId: string | null;
  status: string;
  engine: string;
  engineVersion: string;
  storageType: string | null;
  allocatedStorage: number | null;
  iops: number | null;
  port: number | null;
  availabilityZone: string | null;
  encrypted: boolean;
  masterUsername: string | null;
  optionGroupName: string | null;
  vpcId: string | null;
  createTime: string | null;
}

export interface ClusterSnapshotSource {
  id: string;
  arn: string;
  clusterId: string | null;
  status: string;
  engine: string;
  engineVersion: string;
  storageType: string | null;
  encrypted: boolean;
  masterUsername: string | null;
  vpcId: string | null;
  createTime: string | null;
}

export interface ClusterWithInstances {
  cluster: DbCluster;
  instances: DbInstance[];
}

export interface MonitoringRequest {
  databaseInsightsMode?: 'standard' | 'advanced';
  performanceInsights?: boolean;
  performanceInsightsRetentionPeriod?: number;
  performanceInsightsKmsKeyId?: string;
}

/** The settings a new DB instance shares across create, read replica and the restores. */
export interface InstanceSettingsRequest {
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
  tags?: Tag[];
}

export interface CredentialsRequest {
  masterUsername?: string;
  masterPassword?: string;
  manageMasterPassword?: boolean;
  masterUserSecretKmsKeyId?: string;
}

export interface BackupRequest {
  backupRetentionPeriod?: number;
  preferredBackupWindow?: string;
}

export interface CreateInstanceRequest
  extends InstanceSettingsRequest, CredentialsRequest, BackupRequest {
  id: string;
  engine: ServedEngine;
  engineVersion?: string;
  clusterId?: string;
  promotionTier?: number;
  databaseName?: string;
  storageEncrypted?: boolean;
  kmsKeyId?: string;
  preferredMaintenanceWindow?: string;
  monitoring?: MonitoringRequest;
}

export interface ServerlessV2Scaling {
  minCapacity: number;
  maxCapacity: number;
}

export interface ClusterInstanceRequest {
  instanceClass: string;
  availabilityZone?: string;
  publiclyAccessible?: boolean;
  parameterGroupName?: string;
  promotionTier?: number;
  caCertificateIdentifier?: string;
  autoMinorVersionUpgrade?: boolean;
}

export type AuroraStorageType = 'aurora' | 'aurora-iopt1';

export interface ClusterSettingsRequest extends BackupRequest {
  serverlessV2Scaling?: ServerlessV2Scaling;
  writer: ClusterInstanceRequest;
  storageType?: AuroraStorageType;
  subnetGroupName?: string;
  vpcSecurityGroupIds?: string[];
  port?: number;
  iamDatabaseAuthentication?: boolean;
  clusterParameterGroupName?: string;
  copyTagsToSnapshot?: boolean;
  logExports?: string[];
  deletionProtection?: boolean;
  tags?: Tag[];
}

export interface CreateClusterRequest extends ClusterSettingsRequest, CredentialsRequest {
  id: string;
  engine: 'aurora-mysql' | 'aurora-postgresql';
  engineVersion?: string;
  createReplica?: boolean;
  enableHttpEndpoint?: boolean;
  databaseName?: string;
  storageEncrypted?: boolean;
  kmsKeyId?: string;
  preferredMaintenanceWindow?: string;
  monitoring?: MonitoringRequest;
}

export interface LogExportsChange {
  enable: string[];
  disable: string[];
}

/** What the form was opened with. The API compares the parts that a save changes. */
export interface LoadedDatabase {
  /** The API applies the difference to the security groups that the database has now. */
  vpcSecurityGroupIds: string[];
  monitoring: Pick<
    DbInstance,
    'databaseInsightsMode' | 'performanceInsightsEnabled' | 'performanceInsightsRetentionPeriod'
  >;
  hasBackups: boolean;
  hasManagedPassword: boolean;
}

export interface LoadedInstance extends LoadedDatabase {
  storage: Pick<
    DbInstance,
    'storageType' | 'allocatedStorage' | 'iops' | 'storageThroughput' | 'maxAllocatedStorage'
  >;
}

export interface LoadedCluster extends LoadedDatabase {
  capacity: DbCluster['serverlessV2Scaling'];
}

interface ModifyCommonRequest extends BackupRequest {
  applyImmediately: boolean;
  newId?: string;
  engineVersion?: string;
  masterPassword?: string;
  manageMasterPassword?: boolean;
  masterUserSecretKmsKeyId?: string;
  vpcSecurityGroupIds?: string[];
  port?: number;
  iamDatabaseAuthentication?: boolean;
  copyTagsToSnapshot?: boolean;
  logExports?: LogExportsChange;
  preferredMaintenanceWindow?: string;
  deletionProtection?: boolean;
  monitoring?: MonitoringRequest;
}

export interface ModifyInstanceRequest extends ModifyCommonRequest {
  loaded: LoadedInstance;
  instanceClass?: string;
  multiAZ?: boolean;
  storageType?: string;
  allocatedStorage?: number;
  iops?: number;
  storageThroughput?: number;
  maxAllocatedStorage?: number;
  publiclyAccessible?: boolean;
  caCertificateIdentifier?: string;
  parameterGroupName?: string;
  optionGroupName?: string;
  autoMinorVersionUpgrade?: boolean;
}

export interface ModifyClusterRequest extends ModifyCommonRequest {
  loaded: LoadedCluster;
  storageType?: AuroraStorageType;
  /** Only the end of the range that was changed. */
  serverlessV2Scaling?: Partial<ServerlessV2Scaling>;
  enableHttpEndpoint?: boolean;
  clusterParameterGroupName?: string;
}

export interface ReadReplicaRequest extends InstanceSettingsRequest {
  id: string;
  monitoring?: MonitoringRequest;
}

export interface RestoreInstanceRequest extends InstanceSettingsRequest, BackupRequest {
  id: string;
  /** ISO time; the latest restorable time when left out. */
  restoreTime?: string;
}

export interface RestoreClusterRequest extends ClusterSettingsRequest {
  id: string;
  restoreTime?: string;
}

/** A DB instance snapshot that becomes an Aurora cluster. */
export interface MigrateSnapshotRequest extends ClusterSettingsRequest {
  id: string;
  engineVersion: string;
  /** Left out, the cluster keeps the encryption of the snapshot. */
  kmsKeyId?: string;
}
