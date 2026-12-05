import type { DbCluster, DbInstance } from '../rds-types';
import type { Recommendation } from './databases-types';

const ACCOUNT_ARN_PREFIX = 'arn:aws:rds:us-east-1:000000000000';

export function createInstance(id: string, overrides: Partial<DbInstance> = {}): DbInstance {
  return {
    id,
    arn: `${ACCOUNT_ARN_PREFIX}:db:${id}`,
    resourceId: `db-${id.toUpperCase()}`,
    status: 'available',
    engine: 'postgres',
    engineVersion: '18.3',
    instanceClass: 'db.t3.micro',
    clusterId: null,
    availabilityZone: 'us-east-1a',
    secondaryAvailabilityZone: null,
    multiAZ: false,
    storageType: 'gp3',
    allocatedStorage: 20,
    maxAllocatedStorage: null,
    iops: null,
    storageThroughput: 125,
    storageEncrypted: false,
    kmsKeyId: null,
    masterUsername: 'postgres',
    databaseName: null,
    endpoint: { address: '127.0.0.1', port: 9300 },
    vpcId: 'vpc-00000000000000001',
    subnetGroup: {
      name: 'default',
      description: 'default',
      status: 'Complete',
      subnets: [{ id: 'subnet-1', availabilityZone: 'us-east-1a', status: 'Active' }],
    },
    securityGroups: [{ id: 'sg-1', status: 'active' }],
    publiclyAccessible: true,
    parameterGroups: [{ name: 'default.postgres18', applyStatus: 'in-sync' }],
    optionGroups: [{ name: 'default:postgres-18', status: 'in-sync' }],
    caCertificateIdentifier: 'rds-ca-rsa2048-g1',
    certificateValidTill: '2027-11-21T07:56:44.000Z',
    backupRetentionPeriod: 1,
    preferredBackupWindow: '07:00-07:30',
    preferredMaintenanceWindow: 'mon:08:00-mon:08:30',
    latestRestorableTime: '2026-11-21T08:00:00.000Z',
    createTime: '2026-11-21T07:56:44.000Z',
    deletionProtection: false,
    autoMinorVersionUpgrade: true,
    performanceInsightsEnabled: false,
    iamDatabaseAuthenticationEnabled: false,
    monitoringInterval: 0,
    performanceInsightsRetentionPeriod: null,
    performanceInsightsKmsKeyId: null,
    databaseInsightsMode: 'standard',
    upgradeRolloutOrder: 'second',
    promotionTier: null,
    readReplicaSourceId: null,
    readReplicaIds: [],
    statusInfos: [],
    pendingModifiedValues: {},
    masterUserSecret: null,
    licenseModel: 'postgresql-license',
    networkType: 'IPV4',
    enabledCloudwatchLogsExports: [],
    copyTagsToSnapshot: false,
    tags: [],
    ...overrides,
  };
}

export function createCluster(id: string, overrides: Partial<DbCluster> = {}): DbCluster {
  return {
    id,
    arn: `${ACCOUNT_ARN_PREFIX}:cluster:${id}`,
    resourceId: `cluster-${id.toUpperCase()}`,
    status: 'available',
    engine: 'aurora-postgresql',
    engineVersion: '17.9',
    engineMode: 'provisioned',
    endpoint: { address: '127.0.0.1', port: 9304 },
    readerEndpoint: { address: '127.0.0.1', port: 9304 },
    port: 9304,
    members: [],
    availabilityZones: ['us-east-1a', 'us-east-1b', 'us-east-1c'],
    multiAZ: false,
    databaseName: null,
    masterUsername: 'postgres',
    subnetGroupName: 'default',
    securityGroups: [{ id: 'sg-1', status: 'active' }],
    parameterGroupName: 'default.aurora-postgresql17',
    backupRetentionPeriod: 1,
    preferredBackupWindow: '07:00-07:30',
    preferredMaintenanceWindow: 'mon:08:00-mon:08:30',
    earliestRestorableTime: '2026-11-21T07:56:44.000Z',
    latestRestorableTime: '2026-11-21T08:00:00.000Z',
    createTime: '2026-11-21T07:56:44.000Z',
    deletionProtection: false,
    storageEncrypted: false,
    storageType: null,
    kmsKeyId: null,
    httpEndpointEnabled: false,
    serverlessV2Scaling: { minCapacity: 0.5, maxCapacity: 2 },
    iamDatabaseAuthenticationEnabled: false,
    performanceInsightsEnabled: false,
    performanceInsightsRetentionPeriod: null,
    performanceInsightsKmsKeyId: null,
    databaseInsightsMode: 'standard',
    upgradeRolloutOrder: 'second',
    masterUserSecret: null,
    copyTagsToSnapshot: false,
    enabledCloudwatchLogsExports: [],
    tags: [],
    ...overrides,
  };
}

/** An Aurora cluster with a writer and a reader in two zones. */
export function createAuroraCluster(id: string): {
  cluster: DbCluster;
  writer: DbInstance;
  reader: DbInstance;
} {
  const member = { engine: 'aurora-postgresql', instanceClass: 'db.serverless', clusterId: id };
  const writer = createInstance(`${id}-1`, {
    ...member,
    endpoint: { address: '127.0.0.1', port: 9305 },
  });
  const reader = createInstance(`${id}-2`, {
    ...member,
    availabilityZone: 'us-east-1b',
    endpoint: { address: '127.0.0.1', port: 9306 },
  });
  const cluster = createCluster(id, {
    members: [
      { instanceId: writer.id, isWriter: true, promotionTier: 1, parameterGroupStatus: 'in-sync' },
      { instanceId: reader.id, isWriter: false, promotionTier: 1, parameterGroupStatus: 'in-sync' },
    ],
  });
  return { cluster, writer, reader };
}

export function createRecommendation(
  id: string,
  severity: string,
  overrides: Partial<Recommendation> = {},
): Recommendation {
  return {
    id,
    typeId: 'deletion-protection-turned-off',
    severity,
    status: 'active',
    category: 'reliability',
    detection: 'Deletion protection is turned off.',
    recommendation: 'Turn on deletion protection.',
    ...overrides,
  };
}
