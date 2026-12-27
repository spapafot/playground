import {
  type AccessKey,
  type Bucket,
  type BucketCorsRule as BucketCorsRuleOutput,
  type BucketMetricName,
  CreateBucketAccessKeyCommand,
  CreateBucketCommand,
  DeleteBucketAccessKeyCommand,
  DeleteBucketCommand,
  GetBucketAccessKeysCommand,
  GetBucketMetricDataCommand,
  GetBucketsCommand,
  type MetricDatapoint,
  type MetricUnit,
  SetResourceAccessForBucketCommand,
  UpdateBucketBundleCommand,
  UpdateBucketCommand,
} from '@aws-sdk/client-lightsail';
import type { MetricPoint, MetricSeries } from '../../cloudwatch/metrics/metrics-service.js';
import { applyListEdit, assertLoadedState } from '../../shared/loaded-state.js';
import { LightsailRequestError } from '../instances/lightsail-request-error.js';
import type { LightsailContext } from '../lightsail-context.js';
import {
  type LightsailLocation,
  type LightsailTag,
  type LightsailTagInput,
  toIso,
  toLocation,
  toSdkTags,
  toTags,
} from '../lightsail-mappers.js';
import { collectPages } from '../lightsail-pages.js';

/** Who may read the bucket's objects without credentials: nobody, or everyone. */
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
  /** Instance is the only type Lightsail grants bucket access to. */
  resourceType: string | null;
}

export interface BucketAccessLogConfig {
  enabled: boolean;
  destination: string | null;
  prefix: string | null;
}

export interface BucketSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  /** Region-wide: the zone is always "all". */
  location: LightsailLocation;
  /** Where the emulator serves the bucket, path style: https://127.0.0.1:9297/<name>. */
  url: string | null;
  bundleId: string | null;
  /** The plan can be changed once; afterwards this is false. */
  ableToUpdateBundle: boolean;
  /** OK or Unknown. */
  state: string;
  stateMessage: string | null;
  objectVersioning: ObjectVersioning;
  accessRules: BucketAccessRules;
  /** AWS account IDs with read-only access to every object. */
  readonlyAccessAccounts: string[];
  /** Instances that may read and write the bucket. */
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

/** The bucket page: the summary plus what only a read of one bucket answers. */
export interface BucketDetail extends BucketSummary {
  corsRules: BucketCorsRule[];
}

/** An access key as listed; the secret is only in the create response. */
export interface BucketAccessKey {
  accessKeyId: string;
  /** Active or Inactive. */
  status: string;
  createdAt: string | null;
  lastUsedAt: string | null;
  lastUsedRegion: string | null;
  lastUsedService: string | null;
}

export interface CreatedBucketAccessKey extends BucketAccessKey {
  secretAccessKey: string;
}

export interface CreateBucketInput {
  bucketName: string;
  bundleId: string;
  enableObjectVersioning?: boolean;
  tags?: readonly LightsailTagInput[];
}

export interface UpdateBucketInput {
  accessRules?: Partial<BucketAccessRules>;
  versioning?: 'Enabled' | 'Suspended';
  readonlyAccessAccounts?: string[];
  accessLogConfig?: { enabled: false } | { enabled: true; destination: string; prefix?: string };
  /** Every rule: the list replaces the stored one, and an empty list removes them. */
  corsRules?: BucketCorsRule[];
  /** What the edit started from. Without the accounts the list replaces the current one. */
  loaded?: {
    accessRules?: { getObject: string; allowPublicOverrides: boolean };
    readonlyAccessAccounts?: string[];
    accessLogConfig?: BucketAccessLogConfig;
    corsRules?: BucketCorsRule[];
  };
}

export interface MetricWindow {
  startTime: Date;
  endTime: Date;
  /** Seconds per datapoint. */
  period: number;
}

interface BucketMetric {
  id: string;
  label: string;
  metricName: BucketMetricName;
  /** The emulator refuses any unit but the metric's own. */
  unit: MetricUnit;
}

/** The console's two bucket graphs; the emulator answers both from the bucket's objects. */
const BUCKET_METRICS: readonly BucketMetric[] = [
  { id: 'bucketSize', label: 'Bucket size', metricName: 'BucketSizeBytes', unit: 'Bytes' },
  {
    id: 'numberOfObjects',
    label: 'Number of objects',
    metricName: 'NumberOfObjects',
    unit: 'Count',
  },
];

const OBJECT_VERSIONING_VALUES = new Set<string>(['NeverEnabled', 'Enabled', 'Suspended']);

function toObjectVersioning(value: string | undefined): ObjectVersioning {
  return value && OBJECT_VERSIONING_VALUES.has(value)
    ? (value as ObjectVersioning)
    : 'NeverEnabled';
}

export function toBucketSummary(bucket: Bucket, region: string): BucketSummary {
  return {
    name: bucket.name ?? '',
    arn: bucket.arn ?? null,
    createdAt: toIso(bucket.createdAt),
    location: toLocation(bucket.location, region),
    url: bucket.url ?? null,
    bundleId: bucket.bundleId ?? null,
    ableToUpdateBundle: bucket.ableToUpdateBundle ?? false,
    state: bucket.state?.code ?? 'Unknown',
    stateMessage: bucket.state?.message ?? null,
    objectVersioning: toObjectVersioning(bucket.objectVersioning),
    accessRules: {
      getObject: bucket.accessRules?.getObject === 'public' ? 'public' : 'private',
      allowPublicOverrides: bucket.accessRules?.allowPublicOverrides ?? false,
    },
    readonlyAccessAccounts: bucket.readonlyAccessAccounts ?? [],
    resourcesReceivingAccess: (bucket.resourcesReceivingAccess ?? []).map((resource) => ({
      name: resource.name ?? '',
      resourceType: resource.resourceType ?? null,
    })),
    accessLogConfig: {
      enabled: bucket.accessLogConfig?.enabled ?? false,
      destination: bucket.accessLogConfig?.destination ?? null,
      prefix: bucket.accessLogConfig?.prefix ?? null,
    },
    tags: toTags(bucket.tags),
  };
}

function toCorsRule(rule: BucketCorsRuleOutput): BucketCorsRule {
  return {
    ...rule,
    allowedMethods: rule.allowedMethods ?? [],
    allowedOrigins: rule.allowedOrigins ?? [],
  };
}

export function toBucketAccessKey(accessKey: AccessKey): BucketAccessKey {
  return {
    accessKeyId: accessKey.accessKeyId ?? '',
    status: accessKey.status ?? 'Active',
    createdAt: toIso(accessKey.createdAt),
    lastUsedAt: toIso(accessKey.lastUsed?.lastUsedDate),
    // The emulator answers "N/A" for a key that was never used
    lastUsedRegion: usedValue(accessKey.lastUsed?.region),
    lastUsedService: usedValue(accessKey.lastUsed?.serviceName),
  };
}

function usedValue(value: string | undefined): string | null {
  return value && value !== 'N/A' ? value : null;
}

/** Points ascending by time, from the statistic the graphs show (Average). */
export function toMetricPoints(datapoints: readonly MetricDatapoint[] | undefined): MetricPoint[] {
  return (datapoints ?? [])
    .filter(
      (point): point is MetricDatapoint & { timestamp: Date } => point.timestamp !== undefined,
    )
    .map((point) => ({ timestamp: point.timestamp.toISOString(), value: point.average ?? 0 }))
    .sort((first, second) => first.timestamp.localeCompare(second.timestamp));
}

export async function listBuckets(context: LightsailContext): Promise<BucketSummary[]> {
  const buckets = await collectPages(async (pageToken) => {
    const output = await context
      .lightsail()
      .send(new GetBucketsCommand({ pageToken, includeConnectedResources: true }));
    return { items: output.buckets, nextPageToken: output.nextPageToken };
  });
  return buckets.map((bucket) => toBucketSummary(bucket, context.region));
}

/** A missing bucket is a NotFoundException (404). */
export async function getBucket(
  context: LightsailContext,
  bucketName: string,
): Promise<BucketDetail> {
  const output = await context
    .lightsail()
    .send(
      new GetBucketsCommand({ bucketName, includeConnectedResources: true, includeCors: true }),
    );
  const bucket = output.buckets?.find((candidate) => candidate.name === bucketName);
  return {
    ...toBucketSummary(bucket ?? { name: bucketName }, context.region),
    corsRules: (bucket?.cors?.rules ?? []).map(toCorsRule),
  };
}

export async function createBucket(
  context: LightsailContext,
  input: CreateBucketInput,
): Promise<BucketSummary> {
  const output = await context.lightsail().send(
    new CreateBucketCommand({
      bucketName: input.bucketName,
      bundleId: input.bundleId,
      enableObjectVersioning: input.enableObjectVersioning,
      tags: toSdkTags(input.tags),
    }),
  );
  return toBucketSummary(output.bucket ?? { name: input.bucketName }, context.region);
}

/** Without forceDelete the emulator refuses a bucket that holds objects or object versions. */
export async function deleteBucket(
  context: LightsailContext,
  bucketName: string,
  forceDelete: boolean,
): Promise<void> {
  await context
    .lightsail()
    .send(new DeleteBucketCommand({ bucketName, forceDelete: forceDelete || undefined }));
}

async function assertBucketExists(context: LightsailContext, bucketName: string): Promise<void> {
  const buckets = await listBuckets(context);
  if (buckets.some((bucket) => bucket.name === bucketName)) return;
  throw new LightsailRequestError(
    'OperationFailureException',
    `The bucket ${bucketName} no longer exists. Choose another destination bucket.`,
  );
}

/**
 * UpdateBucket keeps what it is not sent, also one of the access rules, but takes a whole list.
 * The switch for public objects means something only in a private bucket, so the two access rules
 * are one setting: `loaded` has to match both. So are the destination and the prefix of the access
 * logs, and the CORS rules, as the first one that matches a request counts.
 */
export async function updateBucket(
  context: LightsailContext,
  bucketName: string,
  { loaded, ...changes }: UpdateBucketInput,
): Promise<void> {
  const current = loaded && (await getBucket(context, bucketName));
  if (current && changes.accessRules) {
    assertLoadedState(`The access of ${bucketName}`, loaded.accessRules, current.accessRules);
  }
  if (current && changes.accessLogConfig) {
    assertLoadedState(
      `The access logging of ${bucketName}`,
      loaded.accessLogConfig,
      current.accessLogConfig,
    );
  }
  if (current && changes.corsRules) {
    assertLoadedState(`The CORS rules of ${bucketName}`, loaded.corsRules, current.corsRules);
  }
  const { accessLogConfig } = changes;
  if (accessLogConfig?.enabled && accessLogConfig.destination) {
    await assertBucketExists(context, accessLogConfig.destination);
  }
  const readonlyAccessAccounts =
    current && changes.readonlyAccessAccounts && loaded.readonlyAccessAccounts
      ? applyListEdit(
          current.readonlyAccessAccounts,
          loaded.readonlyAccessAccounts,
          changes.readonlyAccessAccounts,
        )
      : changes.readonlyAccessAccounts;
  await context.lightsail().send(
    new UpdateBucketCommand({
      bucketName,
      accessRules: changes.accessRules,
      versioning: changes.versioning,
      readonlyAccessAccounts,
      accessLogConfig: changes.accessLogConfig,
      cors: changes.corsRules && { rules: changes.corsRules },
    }),
  );
}

/** Works once: a second change is refused until the next billing cycle (400). */
export async function updateBucketBundle(
  context: LightsailContext,
  bucketName: string,
  bundleId: string,
): Promise<void> {
  await context.lightsail().send(new UpdateBucketBundleCommand({ bucketName, bundleId }));
}

export async function listBucketAccessKeys(
  context: LightsailContext,
  bucketName: string,
): Promise<BucketAccessKey[]> {
  const output = await context.lightsail().send(new GetBucketAccessKeysCommand({ bucketName }));
  return (output.accessKeys ?? []).map(toBucketAccessKey);
}

/** A bucket holds at most two keys; the emulator refuses a third (400 with its message). */
export async function createBucketAccessKey(
  context: LightsailContext,
  bucketName: string,
): Promise<CreatedBucketAccessKey> {
  const output = await context.lightsail().send(new CreateBucketAccessKeyCommand({ bucketName }));
  const accessKey = output.accessKey ?? {};
  return { ...toBucketAccessKey(accessKey), secretAccessKey: accessKey.secretAccessKey ?? '' };
}

export async function deleteBucketAccessKey(
  context: LightsailContext,
  bucketName: string,
  accessKeyId: string,
): Promise<void> {
  await context.lightsail().send(new DeleteBucketAccessKeyCommand({ bucketName, accessKeyId }));
}

/** The emulator grants access only to an instance that is running or stopped. */
export async function setResourceAccess(
  context: LightsailContext,
  bucketName: string,
  resourceName: string,
  access: ResourceAccess,
): Promise<void> {
  await context
    .lightsail()
    .send(new SetResourceAccessForBucketCommand({ bucketName, resourceName, access }));
}

/** BucketSizeBytes and NumberOfObjects over the window; the emulator answers the current value. */
export async function getBucketMetrics(
  context: LightsailContext,
  bucketName: string,
  window: MetricWindow,
): Promise<MetricSeries[]> {
  return Promise.all(
    BUCKET_METRICS.map(async (metric) => {
      const output = await context.lightsail().send(
        new GetBucketMetricDataCommand({
          bucketName,
          metricName: metric.metricName,
          startTime: window.startTime,
          endTime: window.endTime,
          period: window.period,
          statistics: ['Average'],
          unit: metric.unit,
        }),
      );
      return { id: metric.id, label: metric.label, points: toMetricPoints(output.metricData) };
    }),
  );
}
