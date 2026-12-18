import type { BucketManagement, LifecycleRule, ReplicationRule } from './management-types';

export const MANAGEMENT_ROUTE = 'GET /api/s3/buckets/demo/management';

export function createLifecycleRule(overrides: Partial<LifecycleRule> = {}): LifecycleRule {
  return {
    name: 'old logs',
    enabled: true,
    filter: { prefix: 'logs/', tags: {}, minObjectSize: null, maxObjectSize: null },
    transitions: [{ days: 30, storageClass: 'STANDARD_IA' }],
    expirationDays: 365,
    deletesExpiredDeleteMarkers: false,
    noncurrentTransitions: [],
    noncurrentExpiration: null,
    abortIncompleteUploadsDays: null,
    usesDates: false,
    ...overrides,
  };
}

export function createReplicationRule(overrides: Partial<ReplicationRule> = {}): ReplicationRule {
  return {
    name: 'copy all',
    enabled: true,
    priority: 0,
    filter: { prefix: '', tags: {} },
    destinationBucket: 'replicas',
    storageClass: null,
    replicaKmsKeyId: null,
    replicationTimeControl: false,
    metrics: false,
    deleteMarkers: true,
    replicaModifications: false,
    ...overrides,
  };
}

/** The management settings of a bucket without any rules. */
export function createManagement(overrides: Partial<BucketManagement> = {}): BucketManagement {
  return {
    lifecycle: {
      status: 'ok',
      value: { transitionMinimumSize: 'all_storage_classes_128K', rules: [] },
    },
    replication: { status: 'ok', value: { roleArn: '', rules: [] } },
    inventory: { status: 'ok', value: [] },
    ...overrides,
  };
}
