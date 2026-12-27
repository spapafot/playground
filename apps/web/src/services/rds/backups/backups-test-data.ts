import { screen, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';

import type { DatabaseKind } from '../rds-paths';
import type { AutomatedBackup, ExportTask, KmsKey, Snapshot } from './backups-types';

const ARN_PREFIX = 'arn:aws:rds:us-east-1:000000000000';
export const CREATED = '2026-11-21T08:31:32.652Z';
export const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/key-mine';
export const AWS_KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/key-aws-rds';
export const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-rds-backups-role';

export const API = {
  instances: '/api/rds/db-instances',
  clusters: '/api/rds/db-clusters',
  instanceSnapshots: '/api/rds/db-snapshots',
  clusterSnapshots: '/api/rds/db-cluster-snapshots',
  snapshot: (kind: DatabaseKind, id: string) =>
    `/api/rds/${kind === 'instance' ? 'db-snapshots' : 'db-cluster-snapshots'}/${id}`,
  upgradeTargets: (id: string) => `/api/rds/db-snapshots/${id}/upgrade-targets`,
  tags: (arn: string) => `/api/rds/tags?resourceArn=${encodeURIComponent(arn)}`,
  exportTasks: '/api/rds/export-tasks',
  automatedBackups: '/api/rds/automated-backups',
  buckets: '/api/rds/export/s3-buckets',
  serviceRoles: '/api/rds/export/service-roles',
  kmsKeys: '/api/rds/export/kms-keys',
};

export function createSnapshot(
  kind: DatabaseKind,
  id: string,
  overrides: Partial<Snapshot> = {},
): Snapshot {
  return {
    kind,
    id,
    arn: `${ARN_PREFIX}:${kind === 'instance' ? 'snapshot' : 'cluster-snapshot'}:${id}`,
    databaseId: kind === 'instance' ? 'lc-pg' : 'lc-apg',
    status: 'available',
    percentProgress: 100,
    snapshotType: 'manual',
    engine: kind === 'instance' ? 'postgres' : 'aurora-postgresql',
    engineVersion: kind === 'instance' ? '16.4' : '17.9',
    engineMode: kind === 'instance' ? null : 'provisioned',
    licenseModel: 'postgresql-license',
    createTime: CREATED,
    databaseCreateTime: CREATED,
    allocatedStorage: kind === 'instance' ? 20 : null,
    storageType: kind === 'instance' ? 'gp3' : null,
    storageThroughput: kind === 'instance' ? 125 : null,
    iops: null,
    availabilityZone: kind === 'instance' ? 'us-east-1a' : null,
    availabilityZones: kind === 'instance' ? [] : ['us-east-1a', 'us-east-1b'],
    vpcId: kind === 'instance' ? null : 'vpc-random',
    port: kind === 'instance' ? 5433 : null,
    encrypted: false,
    kmsKeyId: null,
    masterUsername: 'postgres',
    optionGroupName: null,
    iamDatabaseAuthenticationEnabled: false,
    sourceSnapshot: null,
    resourceId: kind === 'instance' ? 'db-ABC' : 'cluster-ABC',
    tags: [],
    ...overrides,
  };
}

export function createExportTask(id: string, overrides: Partial<ExportTask> = {}): ExportTask {
  return {
    id,
    sourceArn: `${ARN_PREFIX}:snapshot:lc-snap`,
    sourceType: 'SNAPSHOT',
    status: 'COMPLETE',
    percentProgress: 100,
    s3Bucket: 'lc-bucket',
    s3Prefix: null,
    iamRoleArn: ROLE_ARN,
    kmsKeyId: KEY_ARN,
    exportOnly: [],
    snapshotTime: CREATED,
    taskStartTime: CREATED,
    taskEndTime: CREATED,
    failureCause: null,
    warningMessage: null,
    ...overrides,
  };
}

export function createAutomatedBackup(
  kind: DatabaseKind,
  databaseId: string,
  overrides: Partial<AutomatedBackup> = {},
): AutomatedBackup {
  return {
    kind,
    databaseId,
    resourceId: `${kind === 'instance' ? 'db' : 'cluster'}-${databaseId.toUpperCase()}`,
    arn: null,
    databaseArn: null,
    status: 'active',
    engine: kind === 'instance' ? 'postgres' : 'aurora-postgresql',
    engineVersion: '16.4',
    earliestRestorableTime: CREATED,
    latestRestorableTime: CREATED,
    availabilityZone: kind === 'instance' ? 'us-east-1a' : null,
    region: 'us-east-1',
    encrypted: false,
    backupRetentionPeriod: 1,
    databaseCreateTime: CREATED,
    ...overrides,
  };
}

export const KMS_KEYS: KmsKey[] = [
  {
    id: 'key-aws-rds',
    arn: AWS_KEY_ARN,
    aliases: ['alias/aws/rds'],
    description: null,
    keyManager: 'AWS',
    createdAt: CREATED,
  },
  {
    id: 'key-mine',
    arn: KEY_ARN,
    aliases: ['alias/lc-rds-backups'],
    description: 'Mine',
    keyManager: 'CUSTOMER',
    createdAt: CREATED,
  },
];

export async function openSelect(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(screen.getByRole('button', { name }));
  return within(screen.getByRole('listbox'));
}
