import type { MockApiResponse } from '../../../test/test-utils';
import type {
  DbCluster,
  DbInstance,
  EngineVersion,
  OrderableInstanceClass,
  ServedEngine,
} from '../rds-types';
import type { StorageOption, SubnetGroupOption, ValidStorage } from './create-types';

/** Fixtures and mocked routes for the create area's page tests. */

export const RDS = '/api/rds';
export const VPC_ID = 'vpc-00000000000000001';
export const SECURITY_GROUP_ID = 'sg-0000000000000000d';
export const SECRET_ARN = 'arn:aws:secretsmanager:us-east-1:000000000000:secret:rds!db-1';

interface EngineFixture {
  engine: ServedEngine;
  version: string;
  family: string;
  majorVersion: string;
  description: string;
  logTypes: string[];
  classes: string[];
}

export const ENGINES: Record<'postgres' | 'mysql' | 'aurora-postgresql', EngineFixture> = {
  postgres: {
    engine: 'postgres',
    version: '18.3',
    family: 'postgres18',
    majorVersion: '18',
    description: 'PostgreSQL 18.3',
    logTypes: ['postgresql', 'upgrade'],
    classes: ['db.m5d.large', 'db.r7g.large', 'db.c6gd.large', 'db.t4g.micro', 'db.t4g.small'],
  },
  mysql: {
    engine: 'mysql',
    version: '8.4.4',
    family: 'mysql8.4',
    majorVersion: '8.4',
    description: 'MySQL 8.4.4',
    logTypes: ['audit', 'error', 'general', 'slowquery'],
    classes: ['db.m5d.large', 'db.r7g.large', 'db.t4g.micro'],
  },
  'aurora-postgresql': {
    engine: 'aurora-postgresql',
    version: '17.9',
    family: 'aurora-postgresql17',
    majorVersion: '17',
    description: 'Aurora PostgreSQL (Compatible with PostgreSQL 17.9)',
    logTypes: ['iam-db-auth-error', 'instance', 'postgresql'],
    classes: ['db.r7g.large', 'db.t4g.medium', 'db.serverless'],
  },
};

export function engineVersion(fixture: EngineFixture): EngineVersion {
  return {
    engine: fixture.engine,
    version: fixture.version,
    majorVersion: fixture.majorVersion,
    description: fixture.description,
    parameterGroupFamily: fixture.family,
    isDefault: true,
    supportsReadReplica: true,
    exportableLogTypes: fixture.logTypes,
    supportedCaCertificates: ['rds-ca-rsa2048-g1'],
    supportedEngineModes: ['provisioned'],
  };
}

function orderable(instanceClass: string): OrderableInstanceClass {
  return {
    instanceClass,
    storageTypes: ['gp2', 'gp3', 'io1', 'io2'],
    minStorage: 20,
    maxStorage: 65536,
    multiAZCapable: true,
    readReplicaCapable: true,
    supportsStorageEncryption: true,
    supportsStorageAutoscaling: true,
    supportsPerformanceInsights: true,
    supportsIamDatabaseAuthentication: true,
    availabilityZones: ['us-east-1a', 'us-east-1b', 'us-east-1c'],
  };
}

export const STORAGE_OPTIONS: StorageOption[] = [
  {
    storageType: 'gp2',
    minStorage: 20,
    maxStorage: 65536,
    supportsIops: false,
    minIops: null,
    maxIops: null,
    minIopsPerGib: null,
    maxIopsPerGib: null,
    supportsThroughput: false,
    minThroughput: null,
    maxThroughput: null,
    maxThroughputPerIops: null,
    supportsStorageAutoscaling: true,
  },
  {
    storageType: 'gp3',
    minStorage: 20,
    maxStorage: 65536,
    supportsIops: true,
    minIops: 3000,
    maxIops: 64000,
    minIopsPerGib: 0.5,
    maxIopsPerGib: 500,
    supportsThroughput: true,
    minThroughput: 125,
    maxThroughput: 4000,
    maxThroughputPerIops: 0.25,
    supportsStorageAutoscaling: true,
  },
  {
    storageType: 'io2',
    minStorage: 100,
    maxStorage: 65536,
    supportsIops: true,
    minIops: 1000,
    maxIops: 256000,
    minIopsPerGib: 0.5,
    maxIopsPerGib: 1000,
    supportsThroughput: false,
    minThroughput: null,
    maxThroughput: null,
    maxThroughputPerIops: null,
    supportsStorageAutoscaling: true,
  },
];

export const SUBNET_GROUP: SubnetGroupOption = {
  name: 'default',
  description: 'default',
  vpcId: VPC_ID,
  status: 'Complete',
  availabilityZones: ['us-east-1a', 'us-east-1b', 'us-east-1c'],
  subnetIds: ['subnet-1', 'subnet-2', 'subnet-3'],
};

export const VALID_STORAGE: ValidStorage[] = [
  {
    storageType: 'gp3',
    sizeRanges: [
      { from: 20, to: 20, step: 1 },
      { from: 22, to: 65536, step: 1 },
    ],
    iopsRanges: [{ from: 3000, to: 64000, step: 1 }],
    iopsToStorageRatio: { from: 0.5, to: 500 },
    throughputRanges: [{ from: 125, to: 4000, step: 1 }],
    supportsStorageAutoscaling: true,
  },
];

/** The engine catalog, class and storage routes of one engine. */
function engineRoutes(fixture: EngineFixture): Record<string, MockApiResponse> {
  const routes: Record<string, MockApiResponse> = {
    [`${RDS}/engine-versions?engine=${fixture.engine}`]: {
      body: { versions: [engineVersion(fixture)] },
    },
    [`${RDS}/orderable-instance-classes?engine=${fixture.engine}&engineVersion=${fixture.version}`]:
      { body: { instanceClasses: fixture.classes.map(orderable) } },
    [`${RDS}/create-options/parameter-groups?family=${fixture.family}`]: {
      body: {
        parameterGroups: [
          {
            name: `default.${fixture.family}`,
            family: fixture.family,
            description: null,
            isDefault: true,
          },
        ],
      },
    },
    [`${RDS}/create-options/cluster-parameter-groups?family=${fixture.family}`]: {
      body: {
        parameterGroups: [
          {
            name: `default.${fixture.family}`,
            family: fixture.family,
            description: null,
            isDefault: true,
          },
        ],
      },
    },
    [`${RDS}/create-options/option-groups?engine=${fixture.engine}&majorVersion=${fixture.majorVersion}`]:
      {
        body: {
          optionGroups: [
            {
              name: `default:${fixture.engine}-${fixture.majorVersion.replace('.', '-')}`,
              description: null,
              isDefault: true,
            },
          ],
        },
      },
  };
  for (const instanceClass of fixture.classes) {
    const query = new URLSearchParams({
      engine: fixture.engine,
      engineVersion: fixture.version,
      instanceClass,
    });
    routes[`${RDS}/create-options/storage-options?${query.toString()}`] = {
      body: { storageOptions: STORAGE_OPTIONS },
    };
  }
  return routes;
}

/** Every picker the create, modify and restore forms read. */
export function pickerRoutes(): Record<string, MockApiResponse> {
  return {
    ...engineRoutes(ENGINES.postgres),
    ...engineRoutes(ENGINES.mysql),
    ...engineRoutes(ENGINES['aurora-postgresql']),
    [`${RDS}/create-options/subnet-groups`]: { body: { subnetGroups: [SUBNET_GROUP] } },
    [`${RDS}/create-options/kms-keys`]: { body: { keys: [] } },
    [`${RDS}/create-options/certificates`]: {
      body: {
        certificates: [
          {
            id: 'rds-ca-rsa2048-g1',
            type: 'CA',
            validTill: '2061-05-24T22:59:00.000Z',
            isDefault: true,
          },
        ],
      },
    },
    '/api/ec2/network/vpcs': {
      body: {
        vpcs: [
          {
            vpcId: VPC_ID,
            name: null,
            cidrBlock: '172.31.0.0/16',
            isDefault: true,
            state: 'available',
          },
        ],
      },
    },
    [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: {
      body: {
        securityGroups: [
          {
            groupId: SECURITY_GROUP_ID,
            groupName: 'default',
            description: 'default VPC security group',
            vpcId: VPC_ID,
          },
        ],
      },
    },
    '/api/ec2/network/security-groups': { body: { securityGroups: [] } },
    '/api/ec2/network/availability-zones': {
      body: {
        availabilityZones: ['us-east-1a', 'us-east-1b', 'us-east-1c'].map((zoneName) => ({
          zoneName,
          zoneId: null,
          zoneType: 'availability-zone',
          state: 'available',
          regionName: 'us-east-1',
        })),
      },
    },
  };
}

export function dbInstance(overrides: Partial<DbInstance> = {}): DbInstance {
  return {
    id: 'lc-rds-create-pg',
    arn: 'arn:aws:rds:us-east-1:000000000000:db:lc-rds-create-pg',
    resourceId: 'db-ABC',
    status: 'available',
    engine: 'postgres',
    engineVersion: '18.3',
    instanceClass: 'db.t4g.micro',
    clusterId: null,
    availabilityZone: 'us-east-1a',
    secondaryAvailabilityZone: null,
    multiAZ: false,
    storageType: 'gp3',
    allocatedStorage: 20,
    maxAllocatedStorage: null,
    iops: null,
    storageThroughput: 125,
    storageEncrypted: true,
    kmsKeyId: null,
    masterUsername: 'postgres',
    databaseName: null,
    endpoint: { address: '127.0.0.1', port: 9300 },
    vpcId: VPC_ID,
    subnetGroup: { name: 'default', description: 'default', status: 'Complete', subnets: [] },
    securityGroups: [{ id: SECURITY_GROUP_ID, status: 'active' }],
    publiclyAccessible: false,
    parameterGroups: [{ name: 'default.postgres18', applyStatus: 'in-sync' }],
    optionGroups: [{ name: 'default:postgres-18', status: 'in-sync' }],
    caCertificateIdentifier: 'rds-ca-rsa2048-g1',
    certificateValidTill: null,
    backupRetentionPeriod: 7,
    preferredBackupWindow: '07:00-07:30',
    preferredMaintenanceWindow: 'mon:08:00-mon:08:30',
    latestRestorableTime: '2026-11-21T08:10:00.000Z',
    createTime: '2026-11-21T08:00:00.000Z',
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
    copyTagsToSnapshot: true,
    tags: [],
    ...overrides,
  };
}

export function dbCluster(overrides: Partial<DbCluster> = {}): DbCluster {
  return {
    id: 'lc-rds-create-apg',
    arn: 'arn:aws:rds:us-east-1:000000000000:cluster:lc-rds-create-apg',
    resourceId: 'cluster-ABC',
    status: 'available',
    engine: 'aurora-postgresql',
    engineVersion: '17.9',
    engineMode: 'provisioned',
    endpoint: { address: '127.0.0.1', port: 9301 },
    readerEndpoint: { address: '127.0.0.1', port: 9301 },
    port: 9301,
    members: [
      {
        instanceId: 'lc-rds-create-apg-instance-1',
        isWriter: true,
        promotionTier: 1,
        parameterGroupStatus: 'in-sync',
      },
    ],
    availabilityZones: ['us-east-1a', 'us-east-1b', 'us-east-1c'],
    multiAZ: false,
    databaseName: null,
    masterUsername: 'postgres',
    subnetGroupName: 'default',
    securityGroups: [{ id: SECURITY_GROUP_ID, status: 'active' }],
    parameterGroupName: 'default.aurora-postgresql17',
    backupRetentionPeriod: 1,
    preferredBackupWindow: '07:00-07:30',
    preferredMaintenanceWindow: 'mon:08:00-mon:08:30',
    earliestRestorableTime: '2026-11-21T08:00:00.204Z',
    latestRestorableTime: '2026-11-21T08:10:00.000Z',
    createTime: '2026-11-21T08:00:00.000Z',
    deletionProtection: false,
    storageEncrypted: true,
    storageType: 'aurora',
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

export function writerInstance(): DbInstance {
  return dbInstance({
    id: 'lc-rds-create-apg-instance-1',
    engine: 'aurora-postgresql',
    engineVersion: '17.9',
    instanceClass: 'db.serverless',
    clusterId: 'lc-rds-create-apg',
    storageType: 'aurora',
    allocatedStorage: null,
    parameterGroups: [{ name: 'default.aurora-postgresql17', applyStatus: 'in-sync' }],
    optionGroups: [],
  });
}
