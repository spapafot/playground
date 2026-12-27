// The storage area's DTOs, matching apps/api/src/services/lightsail/storage. DiskSummary is shared
// (the instance page lists disks too) and lives in ../lightsail-types.
import type { MetricSeries } from '../../../components/MetricChart';
import type { LightsailLocation, LightsailTag, LightsailTagInput } from '../lightsail-types';

export type ObjectAccess = 'private' | 'public';
/** NeverEnabled until versioning is first turned on; afterwards Enabled or Suspended. */
export type ObjectVersioning = 'NeverEnabled' | 'Enabled' | 'Suspended';
export type ResourceAccess = 'allow' | 'deny';

export interface BucketAccessRules {
  getObject: ObjectAccess;
  /** True lets individual objects be made public (or private) despite getObject. */
  allowPublicOverrides: boolean;
}

export interface BucketResourceAccess {
  name: string;
  resourceType: string | null;
}

export interface BucketAccessLogConfig {
  enabled: boolean;
  /** The bucket that the logs go to. Null, like the prefix, while logging is off. */
  destination: string | null;
  prefix: string | null;
}

export interface BucketSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  /** Where the emulator serves the bucket: https://127.0.0.1:9297/<name>. */
  url: string | null;
  bundleId: string | null;
  /** The plan can be changed once; afterwards this is false. */
  ableToUpdateBundle: boolean;
  /** OK or Unknown. */
  state: string;
  stateMessage: string | null;
  objectVersioning: ObjectVersioning;
  accessRules: BucketAccessRules;
  readonlyAccessAccounts: string[];
  resourcesReceivingAccess: BucketResourceAccess[];
  accessLogConfig: BucketAccessLogConfig;
  tags: LightsailTag[];
}

/** A CORS rule as Lightsail names its fields, which differ from S3's. */
export interface BucketCorsRule {
  id?: string;
  allowedMethods: string[];
  allowedOrigins: string[];
  allowedHeaders?: string[];
  exposeHeaders?: string[];
  maxAgeSeconds?: number;
}

export interface BucketDetail extends BucketSummary {
  corsRules: BucketCorsRule[];
}

export interface CreateBucketInput {
  bucketName: string;
  bundleId: string;
  enableObjectVersioning?: boolean;
  tags: LightsailTagInput[];
}

export interface UpdateBucketInput {
  accessRules?: Partial<BucketAccessRules>;
  versioning?: 'Enabled' | 'Suspended';
  readonlyAccessAccounts?: string[];
  accessLogConfig?: { enabled: false } | { enabled: true; destination: string; prefix?: string };
  /** Every rule; an empty list removes them. */
  corsRules?: BucketCorsRule[];
  /** What the page showed. */
  loaded?: Partial<
    Pick<BucketDetail, 'accessRules' | 'readonlyAccessAccounts' | 'accessLogConfig' | 'corsRules'>
  >;
}

export interface BucketAccessKey {
  accessKeyId: string;
  status: string;
  createdAt: string | null;
  lastUsedAt: string | null;
  lastUsedRegion: string | null;
  lastUsedService: string | null;
}

/** Only the create response holds the secret. */
export interface CreatedBucketAccessKey extends BucketAccessKey {
  secretAccessKey: string;
}

export interface BucketFolder {
  prefix: string;
  name: string;
}

export interface BucketObject {
  key: string;
  name: string;
  size: number;
  lastModified: string | null;
}

export interface BucketObjectListing {
  prefix: string;
  folders: BucketFolder[];
  objects: BucketObject[];
  isTruncated: boolean;
}

export interface BucketMetrics {
  metrics: MetricSeries[];
  startTime: string;
  endTime: string;
}

export interface CreateDiskInput {
  diskName: string;
  availabilityZone: string;
  sizeInGb: number;
  /** Creates the disk from this disk snapshot. */
  diskSnapshotName?: string;
  tags: LightsailTagInput[];
}

export interface DiskSnapshotSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  sizeInGb: number | null;
  /** pending, completed, error, unknown. */
  state: string;
  progress: string | null;
  fromDiskName: string | null;
  fromDiskArn: string | null;
  fromInstanceName: string | null;
  fromInstanceArn: string | null;
  isFromAutoSnapshot: boolean;
  tags: LightsailTag[];
}
