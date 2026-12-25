/**
 * The shapes GET /api/rds/db-instances, /db-clusters, /engine-versions,
 * /orderable-instance-classes and /tags answer (apps/api/src/services/rds/shared/rds-dtos.ts).
 * Dates are ISO strings; a missing value is null.
 */

export type ServedEngine = 'aurora-mysql' | 'aurora-postgresql' | 'mysql' | 'postgres' | 'mariadb';

export interface Tag {
  key: string;
  value: string;
}

/** The endpoint a client on this machine dials; the API already replaced the wildcard host. */
export interface Endpoint {
  address: string;
  port: number | null;
}

export interface MasterUserSecret {
  arn: string;
  status: string | null;
  kmsKeyId: string | null;
}

export interface DbInstance {
  id: string;
  arn: string;
  resourceId: string | null;
  status: string;
  engine: string;
  engineVersion: string;
  instanceClass: string;
  clusterId: string | null;
  availabilityZone: string | null;
  secondaryAvailabilityZone: string | null;
  multiAZ: boolean;
  storageType: string | null;
  allocatedStorage: number | null;
  maxAllocatedStorage: number | null;
  iops: number | null;
  storageThroughput: number | null;
  storageEncrypted: boolean;
  kmsKeyId: string | null;
  masterUsername: string | null;
  databaseName: string | null;
  endpoint: Endpoint | null;
  vpcId: string | null;
  subnetGroup: {
    name: string;
    description: string | null;
    status: string | null;
    subnets: { id: string; availabilityZone: string | null; status: string | null }[];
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
  /** Changes waiting for the maintenance window, by the SDK's member name (DBInstanceClass...). */
  pendingModifiedValues: Record<string, string | number | boolean>;
  masterUserSecret: MasterUserSecret | null;
  licenseModel: string | null;
  networkType: string | null;
  enabledCloudwatchLogsExports: string[];
  copyTagsToSnapshot: boolean;
  tags: Tag[];
}

export interface DbClusterMember {
  instanceId: string;
  isWriter: boolean;
  promotionTier: number | null;
  parameterGroupStatus: string | null;
}

export interface DbCluster {
  id: string;
  arn: string;
  resourceId: string | null;
  status: string;
  engine: string;
  engineVersion: string;
  engineMode: string | null;
  endpoint: Endpoint | null;
  readerEndpoint: Endpoint | null;
  port: number | null;
  members: DbClusterMember[];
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
  serverlessV2Scaling: { minCapacity: number | null; maxCapacity: number | null } | null;
  iamDatabaseAuthenticationEnabled: boolean;
  performanceInsightsEnabled: boolean;
  performanceInsightsRetentionPeriod: number | null;
  performanceInsightsKmsKeyId: string | null;
  databaseInsightsMode: string | null;
  upgradeRolloutOrder: string | null;
  masterUserSecret: MasterUserSecret | null;
  copyTagsToSnapshot: boolean;
  enabledCloudwatchLogsExports: string[];
  tags: Tag[];
}

export interface EngineVersion {
  engine: string;
  version: string;
  majorVersion: string | null;
  description: string | null;
  parameterGroupFamily: string | null;
  isDefault: boolean;
  supportsReadReplica: boolean;
  exportableLogTypes: string[];
  supportedCaCertificates: string[];
  supportedEngineModes: string[];
}

export interface OrderableInstanceClass {
  instanceClass: string;
  storageTypes: string[];
  minStorage: number | null;
  maxStorage: number | null;
  multiAZCapable: boolean;
  readReplicaCapable: boolean;
  supportsStorageEncryption: boolean;
  supportsStorageAutoscaling: boolean;
  supportsPerformanceInsights: boolean;
  supportsIamDatabaseAuthentication: boolean;
  availabilityZones: string[];
}

export interface SaveTagsInput {
  resourceArn: string;
  tags: Tag[];
  /** The tags that the form was opened with: the API saves the difference. */
  loaded: Tag[];
}
