import type { BucketProperties } from '../s3-types';

export const PROPERTIES_ROUTE = 'GET /api/s3/buckets/demo/properties';

/** The properties of a new versioned bucket with two tags. */
export function createProperties(overrides: Partial<BucketProperties> = {}): BucketProperties {
  return {
    versioning: { status: 'ok', value: { status: 'Enabled', mfaDelete: 'Disabled' } },
    abac: { status: 'ok', value: { enabled: false } },
    tags: { status: 'ok', value: { team: 'checkout', stage: 'dev' } },
    encryption: {
      status: 'ok',
      value: { type: 'AES256', kmsKeyId: null, bucketKeyEnabled: false, isSseCBlocked: true },
    },
    archiveConfigurations: { status: 'ok', value: [] },
    accessLogging: { status: 'ok', value: null },
    notifications: {
      status: 'ok',
      value: { eventBridgeEnabled: false, eventNotifications: [] },
    },
    transferAcceleration: { status: 'ok', value: { enabled: false } },
    objectLock: { status: 'ok', value: { enabled: false, defaultRetention: null } },
    requesterPays: { status: 'ok', value: { enabled: false } },
    website: { status: 'ok', value: null },
    ...overrides,
  };
}
