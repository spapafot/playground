import type { DBCluster, DBInstance, Tag } from '@aws-sdk/client-rds';
import { type EndpointDto, toEndpointDto } from './endpoint.js';

/** The RDS engines whose wire the emulator serves; the others are records only. */
export const SERVED_ENGINES = [
  'aurora-mysql',
  'aurora-postgresql',
  'mysql',
  'postgres',
  'mariadb',
] as const;
export type ServedEngine = (typeof SERVED_ENGINES)[number];

export function isServedEngine(engine: string | undefined): engine is ServedEngine {
  return SERVED_ENGINES.includes(engine as ServedEngine);
}

export interface TagDto {
  key: string;
  value: string;
}

export interface MasterUserSecretDto {
  arn: string;
  status: string | null;
  kmsKeyId: string | null;
}

export interface SubnetDto {
  id: string;
  availabilityZone: string | null;
  status: string | null;
}

export interface DbInstanceDto {
  id: string;
  arn: string;
  /** DbiResourceId: Performance Insights and automated backups key on it. */
  resourceId: string | null;
  status: string;
  engine: string;
  engineVersion: string;
  instanceClass: string;
  /** The Aurora cluster the instance belongs to; null for a standalone instance. */
  clusterId: string | null;
  availabilityZone: string | null;
  secondaryAvailabilityZone: string | null;
  multiAZ: boolean;
  storageType: string | null;
  /** GiB; Aurora members report 1 or nothing. */
  allocatedStorage: number | null;
  maxAllocatedStorage: number | null;
  iops: number | null;
  storageThroughput: number | null;
  storageEncrypted: boolean;
  kmsKeyId: string | null;
  masterUsername: string | null;
  databaseName: string | null;
  /** The endpoint a client on this machine dials (the wildcard host already rewritten). */
  endpoint: EndpointDto | null;
  vpcId: string | null;
  subnetGroup: {
    name: string;
    description: string | null;
    status: string | null;
    subnets: SubnetDto[];
  } | null;
  securityGroups: { id: string; status: string | null }[];
  publiclyAccessible: boolean;
  parameterGroups: { name: string; applyStatus: string | null }[];
  optionGroups: { name: string; status: string | null }[];
  caCertificateIdentifier: string | null;
  certificateValidTill: string | null;
  backupRetentionPeriod: number;
  preferredBackupWindow: string | null;
  preferredMaintenanceWindow: string | null;
  latestRestorableTime: string | null;
  createTime: string | null;
  deletionProtection: boolean;
  autoMinorVersionUpgrade: boolean;
  performanceInsightsEnabled: boolean;
  /** Days; 7 (free tier) unless changed, 465 with Database Insights Advanced. */
  performanceInsightsRetentionPeriod: number | null;
  performanceInsightsKmsKeyId: string | null;
  /** "standard" or "advanced". */
  databaseInsightsMode: string | null;
  iamDatabaseAuthenticationEnabled: boolean;
  monitoringInterval: number;
  /** "first", "second" or "last": when automatic upgrades reach this database. */
  upgradeRolloutOrder: string | null;
  promotionTier: number | null;
  readReplicaSourceId: string | null;
  readReplicaIds: string[];
  statusInfos: {
    type: string | null;
    status: string | null;
    normal: boolean;
    message: string | null;
  }[];
  /** Changes waiting for the maintenance window, by the SDK's member name. */
  pendingModifiedValues: Record<string, string | number | boolean>;
  masterUserSecret: MasterUserSecretDto | null;
  licenseModel: string | null;
  networkType: string | null;
  enabledCloudwatchLogsExports: string[];
  copyTagsToSnapshot: boolean;
  tags: TagDto[];
}

export interface DbClusterMemberDto {
  instanceId: string;
  isWriter: boolean;
  promotionTier: number | null;
  parameterGroupStatus: string | null;
}

export interface DbClusterDto {
  id: string;
  arn: string;
  resourceId: string | null;
  status: string;
  engine: string;
  engineVersion: string;
  engineMode: string | null;
  /** The writer endpoint; its port is the cluster's Port. */
  endpoint: EndpointDto | null;
  /** The emulator publishes the reader host with the cluster's one Port. */
  readerEndpoint: EndpointDto | null;
  port: number | null;
  members: DbClusterMemberDto[];
  availabilityZones: string[];
  multiAZ: boolean;
  databaseName: string | null;
  masterUsername: string | null;
  subnetGroupName: string | null;
  securityGroups: { id: string; status: string | null }[];
  parameterGroupName: string | null;
  backupRetentionPeriod: number;
  preferredBackupWindow: string | null;
  preferredMaintenanceWindow: string | null;
  earliestRestorableTime: string | null;
  latestRestorableTime: string | null;
  createTime: string | null;
  deletionProtection: boolean;
  storageEncrypted: boolean;
  storageType: string | null;
  kmsKeyId: string | null;
  httpEndpointEnabled: boolean;
  /** Aurora Serverless v2 capacity range in ACUs; null for provisioned-only clusters. */
  serverlessV2Scaling: { minCapacity: number | null; maxCapacity: number | null } | null;
  iamDatabaseAuthenticationEnabled: boolean;
  performanceInsightsEnabled: boolean;
  performanceInsightsRetentionPeriod: number | null;
  performanceInsightsKmsKeyId: string | null;
  databaseInsightsMode: string | null;
  upgradeRolloutOrder: string | null;
  masterUserSecret: MasterUserSecretDto | null;
  copyTagsToSnapshot: boolean;
  enabledCloudwatchLogsExports: string[];
  tags: TagDto[];
}

export function toIsoString(value: Date | undefined): string | null {
  return value ? value.toISOString() : null;
}

export function toTagDtos(tags: Tag[] | undefined): TagDto[] {
  return (tags ?? []).map((tag) => ({ key: tag.Key ?? '', value: tag.Value ?? '' }));
}

function toMasterUserSecretDto(
  secret: DBInstance['MasterUserSecret'] | DBCluster['MasterUserSecret'],
): MasterUserSecretDto | null {
  if (!secret?.SecretArn) return null;
  return {
    arn: secret.SecretArn,
    status: secret.SecretStatus ?? null,
    kmsKeyId: secret.KmsKeyId ?? null,
  };
}

const HIDDEN_PENDING_VALUE = '****';

/** Flattens PendingModifiedValues to its scalar members; the password is never shown. */
export function toPendingValues(
  pending: DBInstance['PendingModifiedValues'],
): Record<string, string | number | boolean> {
  const values: Record<string, string | number | boolean> = {};
  for (const [name, value] of Object.entries(pending ?? {})) {
    if (name === 'MasterUserPassword') {
      values[name] = HIDDEN_PENDING_VALUE;
    } else if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      values[name] = value;
    }
  }
  return values;
}

export function toDbInstanceDto(instance: DBInstance, emulatorHost: string): DbInstanceDto {
  const subnetGroup = instance.DBSubnetGroup;
  return {
    id: instance.DBInstanceIdentifier ?? '',
    arn: instance.DBInstanceArn ?? '',
    resourceId: instance.DbiResourceId ?? null,
    status: instance.DBInstanceStatus ?? 'unknown',
    engine: instance.Engine ?? '',
    engineVersion: instance.EngineVersion ?? '',
    instanceClass: instance.DBInstanceClass ?? '',
    clusterId: instance.DBClusterIdentifier ?? null,
    availabilityZone: instance.AvailabilityZone ?? null,
    secondaryAvailabilityZone: instance.SecondaryAvailabilityZone ?? null,
    multiAZ: instance.MultiAZ ?? false,
    storageType: instance.StorageType ?? null,
    allocatedStorage: instance.AllocatedStorage ?? null,
    maxAllocatedStorage: instance.MaxAllocatedStorage ?? null,
    iops: instance.Iops ?? null,
    storageThroughput: instance.StorageThroughput ?? null,
    storageEncrypted: instance.StorageEncrypted ?? false,
    kmsKeyId: instance.KmsKeyId ?? null,
    masterUsername: instance.MasterUsername ?? null,
    databaseName: instance.DBName ?? null,
    endpoint: toEndpointDto(instance.Endpoint?.Address, instance.Endpoint?.Port, emulatorHost),
    vpcId: subnetGroup?.VpcId ?? null,
    subnetGroup: subnetGroup?.DBSubnetGroupName
      ? {
          name: subnetGroup.DBSubnetGroupName,
          description: subnetGroup.DBSubnetGroupDescription ?? null,
          status: subnetGroup.SubnetGroupStatus ?? null,
          subnets: (subnetGroup.Subnets ?? []).map((subnet) => ({
            id: subnet.SubnetIdentifier ?? '',
            availabilityZone: subnet.SubnetAvailabilityZone?.Name ?? null,
            status: subnet.SubnetStatus ?? null,
          })),
        }
      : null,
    securityGroups: (instance.VpcSecurityGroups ?? []).map((group) => ({
      id: group.VpcSecurityGroupId ?? '',
      status: group.Status ?? null,
    })),
    publiclyAccessible: instance.PubliclyAccessible ?? false,
    parameterGroups: (instance.DBParameterGroups ?? []).map((group) => ({
      name: group.DBParameterGroupName ?? '',
      applyStatus: group.ParameterApplyStatus ?? null,
    })),
    optionGroups: (instance.OptionGroupMemberships ?? []).map((group) => ({
      name: group.OptionGroupName ?? '',
      status: group.Status ?? null,
    })),
    caCertificateIdentifier: instance.CACertificateIdentifier ?? null,
    certificateValidTill: toIsoString(instance.CertificateDetails?.ValidTill),
    backupRetentionPeriod: instance.BackupRetentionPeriod ?? 0,
    preferredBackupWindow: instance.PreferredBackupWindow ?? null,
    preferredMaintenanceWindow: instance.PreferredMaintenanceWindow ?? null,
    latestRestorableTime: toIsoString(instance.LatestRestorableTime),
    createTime: toIsoString(instance.InstanceCreateTime),
    deletionProtection: instance.DeletionProtection ?? false,
    autoMinorVersionUpgrade: instance.AutoMinorVersionUpgrade ?? false,
    performanceInsightsEnabled: instance.PerformanceInsightsEnabled ?? false,
    performanceInsightsRetentionPeriod: instance.PerformanceInsightsRetentionPeriod ?? null,
    performanceInsightsKmsKeyId: instance.PerformanceInsightsKMSKeyId ?? null,
    databaseInsightsMode: instance.DatabaseInsightsMode ?? null,
    iamDatabaseAuthenticationEnabled: instance.IAMDatabaseAuthenticationEnabled ?? false,
    monitoringInterval: instance.MonitoringInterval ?? 0,
    upgradeRolloutOrder: instance.UpgradeRolloutOrder ?? null,
    promotionTier: instance.PromotionTier ?? null,
    readReplicaSourceId: instance.ReadReplicaSourceDBInstanceIdentifier ?? null,
    readReplicaIds: instance.ReadReplicaDBInstanceIdentifiers ?? [],
    statusInfos: (instance.StatusInfos ?? []).map((info) => ({
      type: info.StatusType ?? null,
      status: info.Status ?? null,
      normal: info.Normal ?? true,
      message: info.Message ?? null,
    })),
    pendingModifiedValues: toPendingValues(instance.PendingModifiedValues),
    masterUserSecret: toMasterUserSecretDto(instance.MasterUserSecret),
    licenseModel: instance.LicenseModel ?? null,
    networkType: instance.NetworkType ?? null,
    enabledCloudwatchLogsExports: instance.EnabledCloudwatchLogsExports ?? [],
    copyTagsToSnapshot: instance.CopyTagsToSnapshot ?? false,
    tags: toTagDtos(instance.TagList),
  };
}

export function toDbClusterDto(cluster: DBCluster, emulatorHost: string): DbClusterDto {
  const scaling = cluster.ServerlessV2ScalingConfiguration;
  return {
    id: cluster.DBClusterIdentifier ?? '',
    arn: cluster.DBClusterArn ?? '',
    resourceId: cluster.DbClusterResourceId ?? null,
    status: cluster.Status ?? 'unknown',
    engine: cluster.Engine ?? '',
    engineVersion: cluster.EngineVersion ?? '',
    engineMode: cluster.EngineMode ?? null,
    endpoint: toEndpointDto(cluster.Endpoint, cluster.Port, emulatorHost),
    readerEndpoint: toEndpointDto(cluster.ReaderEndpoint, cluster.Port, emulatorHost),
    port: cluster.Port ?? null,
    members: (cluster.DBClusterMembers ?? []).map((member) => ({
      instanceId: member.DBInstanceIdentifier ?? '',
      isWriter: member.IsClusterWriter ?? false,
      promotionTier: member.PromotionTier ?? null,
      parameterGroupStatus: member.DBClusterParameterGroupStatus ?? null,
    })),
    availabilityZones: cluster.AvailabilityZones ?? [],
    multiAZ: cluster.MultiAZ ?? false,
    databaseName: cluster.DatabaseName ?? null,
    masterUsername: cluster.MasterUsername ?? null,
    subnetGroupName: cluster.DBSubnetGroup ?? null,
    securityGroups: (cluster.VpcSecurityGroups ?? []).map((group) => ({
      id: group.VpcSecurityGroupId ?? '',
      status: group.Status ?? null,
    })),
    parameterGroupName: cluster.DBClusterParameterGroup ?? null,
    backupRetentionPeriod: cluster.BackupRetentionPeriod ?? 0,
    preferredBackupWindow: cluster.PreferredBackupWindow ?? null,
    preferredMaintenanceWindow: cluster.PreferredMaintenanceWindow ?? null,
    earliestRestorableTime: toIsoString(cluster.EarliestRestorableTime),
    latestRestorableTime: toIsoString(cluster.LatestRestorableTime),
    createTime: toIsoString(cluster.ClusterCreateTime),
    deletionProtection: cluster.DeletionProtection ?? false,
    storageEncrypted: cluster.StorageEncrypted ?? false,
    storageType: cluster.StorageType ?? null,
    kmsKeyId: cluster.KmsKeyId ?? null,
    httpEndpointEnabled: cluster.HttpEndpointEnabled ?? false,
    serverlessV2Scaling: scaling
      ? { minCapacity: scaling.MinCapacity ?? null, maxCapacity: scaling.MaxCapacity ?? null }
      : null,
    iamDatabaseAuthenticationEnabled: cluster.IAMDatabaseAuthenticationEnabled ?? false,
    performanceInsightsEnabled: cluster.PerformanceInsightsEnabled ?? false,
    performanceInsightsRetentionPeriod: cluster.PerformanceInsightsRetentionPeriod ?? null,
    performanceInsightsKmsKeyId: cluster.PerformanceInsightsKMSKeyId ?? null,
    databaseInsightsMode: cluster.DatabaseInsightsMode ?? null,
    upgradeRolloutOrder: cluster.UpgradeRolloutOrder ?? null,
    masterUserSecret: toMasterUserSecretDto(cluster.MasterUserSecret),
    copyTagsToSnapshot: cluster.CopyTagsToSnapshot ?? false,
    enabledCloudwatchLogsExports: cluster.EnabledCloudwatchLogsExports ?? [],
    tags: toTagDtos(cluster.TagList),
  };
}
