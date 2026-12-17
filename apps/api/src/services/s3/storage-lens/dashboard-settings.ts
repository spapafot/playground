import type {
  AccountLevel,
  BucketLevel,
  S3BucketDestination,
  StorageLensConfiguration,
  StorageLensDataExportEncryption,
} from '@aws-sdk/client-s3-control';
import { z } from 'zod';

const BUCKET_ARN_PREFIX = 'arn:aws:s3:::';
const MAX_SCOPE_BUCKETS = 50;
const MAX_PREFIX_DEPTH = 10;
const MAX_PERCENTAGE = 100;

/** The advanced metric categories by the member that turns them on, for account and bucket level. */
const METRIC_MEMBERS = {
  activity: 'ActivityMetrics',
  detailedStatusCodes: 'DetailedStatusCodesMetrics',
  costOptimization: 'AdvancedCostOptimizationMetrics',
  dataProtection: 'AdvancedDataProtectionMetrics',
  performance: 'AdvancedPerformanceMetrics',
} as const;
type MetricCategory = keyof typeof METRIC_MEMBERS;
const METRIC_CATEGORIES = Object.keys(METRIC_MEMBERS) as [MetricCategory, ...MetricCategory[]];

const bucketNameSchema = z.string().min(3).max(63);

const exportSchema = z.object({
  format: z.enum(['CSV', 'Parquet']),
  bucketName: bucketNameSchema,
  prefix: z.string().optional(),
  encryption: z.enum(['none', 'SSE-S3', 'SSE-KMS']),
  kmsKeyArn: z.string().min(1).optional(),
});

export const dashboardSettingsSchema = z.object({
  isEnabled: z.boolean(),
  scope: z.object({
    mode: z.enum(['all', 'include', 'exclude']),
    buckets: z.array(bucketNameSchema).max(MAX_SCOPE_BUCKETS),
  }),
  metricCategories: z.array(z.enum(METRIC_CATEGORIES)),
  prefixAggregation: z
    .object({
      delimiter: z.string().length(1),
      maxDepth: z.number().int().min(1).max(MAX_PREFIX_DEPTH),
      minStoragePercentage: z.number().min(1).max(MAX_PERCENTAGE),
    })
    .nullable(),
  isCloudWatchPublished: z.boolean(),
  metricsExport: exportSchema
    .refine(({ encryption, kmsKeyArn }) => encryption !== 'SSE-KMS' || Boolean(kmsKeyArn), {
      message: 'SSE-KMS needs a key',
    })
    .nullable(),
});

/** The part of a Storage Lens configuration that the dashboard form edits. */
export type DashboardSettings = z.infer<typeof dashboardSettingsSchema>;
type MetricsExport = NonNullable<DashboardSettings['metricsExport']>;

function toBucketName(arn: string): string {
  return arn.startsWith(BUCKET_ARN_PREFIX) ? arn.slice(BUCKET_ARN_PREFIX.length) : arn;
}

function toBucketArn(name: string): string {
  return `${BUCKET_ARN_PREFIX}${name}`;
}

function readScope({ Include, Exclude }: StorageLensConfiguration): DashboardSettings['scope'] {
  if (Include?.Buckets?.length) {
    return { mode: 'include', buckets: Include.Buckets.map(toBucketName) };
  }
  if (Exclude?.Buckets?.length) {
    return { mode: 'exclude', buckets: Exclude.Buckets.map(toBucketName) };
  }
  return { mode: 'all', buckets: [] };
}

function readExport(destination: S3BucketDestination | undefined): MetricsExport | null {
  if (!destination) return null;
  const { Encryption, Prefix } = destination;
  const kmsKeyArn = Encryption?.SSEKMS?.KeyId;
  return {
    format: destination.Format === 'Parquet' ? 'Parquet' : 'CSV',
    bucketName: toBucketName(destination.Arn ?? ''),
    ...(Prefix ? { prefix: Prefix } : {}),
    encryption: kmsKeyArn ? 'SSE-KMS' : Encryption?.SSES3 ? 'SSE-S3' : 'none',
    ...(kmsKeyArn ? { kmsKeyArn } : {}),
  };
}

export function readDashboardSettings(configuration: StorageLensConfiguration): DashboardSettings {
  const bucketLevel = configuration.AccountLevel?.BucketLevel;
  const prefixMetrics = bucketLevel?.PrefixLevel?.StorageMetrics;
  const criteria = prefixMetrics?.SelectionCriteria;
  return {
    isEnabled: configuration.IsEnabled ?? false,
    scope: readScope(configuration),
    metricCategories: METRIC_CATEGORIES.filter(
      (category) => bucketLevel?.[METRIC_MEMBERS[category]]?.IsEnabled,
    ),
    prefixAggregation:
      prefixMetrics?.IsEnabled && criteria
        ? {
            delimiter: criteria.Delimiter ?? '/',
            maxDepth: criteria.MaxDepth ?? 1,
            minStoragePercentage: criteria.MinStorageBytesPercentage ?? 1,
          }
        : null,
    isCloudWatchPublished: configuration.DataExport?.CloudWatchMetrics?.IsEnabled ?? false,
    metricsExport: readExport(configuration.DataExport?.S3BucketDestination),
  };
}

function toExportEncryption({
  encryption,
  kmsKeyArn,
}: MetricsExport): StorageLensDataExportEncryption | undefined {
  if (encryption === 'SSE-KMS') return { SSEKMS: { KeyId: kmsKeyArn } };
  return encryption === 'SSE-S3' ? { SSES3: {} } : undefined;
}

function toScope(
  { mode, buckets }: DashboardSettings['scope'],
  { Include, Exclude }: Partial<StorageLensConfiguration>,
): Pick<StorageLensConfiguration, 'Include' | 'Exclude'> {
  const bucketArns = buckets.length > 0 ? buckets.map(toBucketArn) : undefined;
  // A configuration takes either Include or Exclude
  if (mode === 'include') {
    return { Include: { Regions: Include?.Regions, Buckets: bucketArns }, Exclude: undefined };
  }
  if (mode === 'exclude') {
    return { Include: undefined, Exclude: { Regions: Exclude?.Regions, Buckets: bucketArns } };
  }
  return {
    Include: Include?.Regions?.length ? { Regions: Include.Regions } : undefined,
    Exclude: Exclude?.Regions?.length ? { Regions: Exclude.Regions } : undefined,
  };
}

/** The emulator and AWS want a category at both levels, or at neither. */
function toMetricMembers(categories: readonly MetricCategory[]) {
  return Object.fromEntries(
    METRIC_CATEGORIES.map((category) => [
      METRIC_MEMBERS[category],
      categories.includes(category) ? { IsEnabled: true } : undefined,
    ]),
  ) as Pick<AccountLevel & BucketLevel, (typeof METRIC_MEMBERS)[MetricCategory]>;
}

interface ConfigurationTarget {
  id: string;
  accountId: string;
  /** The stored configuration. Parts the form doesn't know, such as Regions, stay as they are. */
  existing?: StorageLensConfiguration;
}

export function toStorageLensConfiguration(
  settings: DashboardSettings,
  { id, accountId, existing }: ConfigurationTarget,
): StorageLensConfiguration {
  const metrics = toMetricMembers(settings.metricCategories);
  const { prefixAggregation, metricsExport } = settings;
  return {
    ...existing,
    Id: id,
    IsEnabled: settings.isEnabled,
    ...toScope(settings.scope, existing ?? {}),
    AccountLevel: {
      ...existing?.AccountLevel,
      ...metrics,
      BucketLevel: {
        ...existing?.AccountLevel?.BucketLevel,
        ...metrics,
        PrefixLevel: prefixAggregation
          ? {
              StorageMetrics: {
                IsEnabled: true,
                SelectionCriteria: {
                  Delimiter: prefixAggregation.delimiter,
                  MaxDepth: prefixAggregation.maxDepth,
                  MinStorageBytesPercentage: prefixAggregation.minStoragePercentage,
                },
              },
            }
          : undefined,
      },
    },
    DataExport: {
      ...existing?.DataExport,
      CloudWatchMetrics: settings.isCloudWatchPublished ? { IsEnabled: true } : undefined,
      S3BucketDestination: metricsExport
        ? {
            Format: metricsExport.format,
            OutputSchemaVersion: 'V_1',
            AccountId: accountId,
            Arn: toBucketArn(metricsExport.bucketName),
            Prefix: metricsExport.prefix || undefined,
            Encryption: toExportEncryption(metricsExport),
          }
        : undefined,
    },
  };
}
