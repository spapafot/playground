// Fixtures for the storage page tests, shaped like the emulator's answers (probe of 2026-11-21).
import type { BucketBundle } from '../lightsail-types';
import type {
  BucketAccessKey,
  BucketObjectListing,
  BucketDetail,
  DiskSnapshotSummary,
} from './storage-types';

export const BUCKETS_API = '/api/lightsail/buckets';
export const DISKS_API = '/api/lightsail/disks';
export const DISK_SNAPSHOTS_API = '/api/lightsail/disk-snapshots';
export const INSTANCES_API = '/api/lightsail/instances';
export const BUCKET_BUNDLES_API = '/api/lightsail/catalog/bucket-bundles';

export function bucketApi(name: string, suffix = ''): string {
  return `${BUCKETS_API}/${encodeURIComponent(name)}${suffix}`;
}

export function diskApi(name: string, suffix = ''): string {
  return `${DISKS_API}/${encodeURIComponent(name)}${suffix}`;
}

export function diskSnapshotApi(name: string): string {
  return `${DISK_SNAPSHOTS_API}/${encodeURIComponent(name)}`;
}

export function objectsApi(bucketName: string, prefix = ''): string {
  return `${bucketApi(bucketName, '/objects')}?prefix=${encodeURIComponent(prefix)}`;
}

export const testBucketBundles: BucketBundle[] = [
  {
    bundleId: 'medium_1_0',
    name: 'Object Storage 100GB',
    price: 3,
    storagePerMonthInGb: 100,
    transferPerMonthInGb: 250,
    isActive: true,
  },
  {
    bundleId: 'small_1_0',
    name: 'Object Storage 5GB',
    price: 1,
    storagePerMonthInGb: 5,
    transferPerMonthInGb: 25,
    isActive: true,
  },
  {
    bundleId: 'large_1_0',
    name: 'Object Storage 250GB',
    price: 5,
    storagePerMonthInGb: 250,
    transferPerMonthInGb: 500,
    isActive: true,
  },
];

export function testBucket(overrides: Partial<BucketDetail> = {}): BucketDetail {
  const name = overrides.name ?? 'lc-ls-st-bucket';
  return {
    name,
    arn: 'arn:aws:lightsail:us-east-1:000000000000:Bucket/507373bb-a746-3b4a-2631-1640165d53cc',
    createdAt: '2026-11-21T13:56:21.163Z',
    location: { regionName: 'us-east-1', availabilityZone: 'all' },
    url: `https://127.0.0.1:9297/${name}`,
    bundleId: 'small_1_0',
    ableToUpdateBundle: true,
    state: 'OK',
    stateMessage: null,
    objectVersioning: 'NeverEnabled',
    accessRules: { getObject: 'private', allowPublicOverrides: false },
    readonlyAccessAccounts: [],
    resourcesReceivingAccess: [],
    accessLogConfig: { enabled: false, destination: null, prefix: null },
    corsRules: [],
    tags: [],
    ...overrides,
  };
}

export function testAccessKey(overrides: Partial<BucketAccessKey> = {}): BucketAccessKey {
  return {
    accessKeyId: 'EMULATORAKR6X2OPIGQ4',
    status: 'Active',
    createdAt: '2026-11-21T13:56:21.223Z',
    lastUsedAt: null,
    lastUsedRegion: null,
    lastUsedService: null,
    ...overrides,
  };
}

export function testListing(overrides: Partial<BucketObjectListing> = {}): BucketObjectListing {
  return {
    prefix: '',
    folders: [{ prefix: 'docs/', name: 'docs' }],
    objects: [
      { key: 'root.txt', name: 'root.txt', size: 2048, lastModified: '2026-11-21T14:02:01.000Z' },
    ],
    isTruncated: false,
    ...overrides,
  };
}

export function testDiskSnapshot(
  overrides: Partial<DiskSnapshotSummary> = {},
): DiskSnapshotSummary {
  return {
    name: 'lc-ls-disk-1-snap',
    arn: 'arn:aws:lightsail:us-east-1:000000000000:DiskSnapshot/6056c4ee-78ac-a8f9-1c73-023769ef02fc',
    createdAt: '2026-11-21T13:57:03.913Z',
    // Snapshots belong to the Region
    location: { regionName: 'us-east-1', availabilityZone: 'all' },
    sizeInGb: 32,
    state: 'completed',
    progress: '100%',
    fromDiskName: 'lc-ls-disk-1',
    fromDiskArn:
      'arn:aws:lightsail:us-east-1:000000000000:Disk/11111111-2222-3333-4444-666666666666',
    fromInstanceName: null,
    fromInstanceArn: null,
    isFromAutoSnapshot: false,
    tags: [],
    ...overrides,
  };
}
