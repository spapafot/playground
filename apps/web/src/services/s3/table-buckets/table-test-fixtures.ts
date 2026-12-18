import type { TableBucketDetail, TableDetail } from './table-buckets-types';

export const BUCKET: TableBucketDetail = {
  name: 'analytics',
  arn: 'arn:aws:s3tables:us-east-1:000000000000:bucket/analytics',
  region: 'us-east-1',
  creationDate: '2026-12-01T10:00:00.000Z',
  isAwsManaged: false,
  encryption: { type: 'AES256', kmsKeyId: null },
  storageClass: 'STANDARD',
  fileRemoval: { isEnabled: true, unreferencedDays: 3, nonCurrentDays: 10 },
  policy: null,
  tags: {},
};
export const TABLE: TableDetail = {
  name: 'orders',
  namespace: 'sales',
  bucketName: 'analytics',
  arn: `${BUCKET.arn}/table/1`,
  creationDate: '2026-12-01T10:00:00.000Z',
  lastModified: '2026-12-01T10:00:00.000Z',
  format: 'ICEBERG',
  metadataLocation: 's3://1--table-s3/metadata/0.json',
  warehouseLocation: 's3://1--table-s3',
  columns: [{ name: 'id', type: 'long', isRequired: true }],
  encryption: { type: 'AES256', kmsKeyId: null },
  storageClass: 'STANDARD',
  compaction: { isEnabled: true, targetFileSizeMB: 512, strategy: 'auto' },
  snapshots: { isEnabled: true, minSnapshotsToKeep: 1, maxSnapshotAgeHours: 120 },
  jobs: {
    compaction: { status: 'Not_Yet_Run', lastRun: null, failureMessage: null },
    snapshots: null,
    fileRemoval: null,
  },
  policy: null,
  tags: {},
};
export const LIST_PATH = '/api/s3/table-buckets';
export const BUCKET_PATH = `${LIST_PATH}/analytics`;
export const TABLE_PATH = `${BUCKET_PATH}/tables/sales/orders`;
