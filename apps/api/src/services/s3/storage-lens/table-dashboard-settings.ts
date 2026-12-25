import type {
  EncryptionConfiguration,
  S3BucketDestination,
  StorageLensConfiguration,
  StorageLensDataExport,
  StorageLensScope,
  StorageLensTableDestination,
} from '@aws-sdk/client-s3tables';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import {
  exportSchema,
  MAX_SCOPE_BUCKETS,
  tableExportSchema,
  toBucketArn,
  toBucketName,
  type MetricsExport,
  type TableExport,
} from './dashboard-settings.js';

const TABLE_BUCKET_ARN_MARKER = ':bucket/';

/** The advanced metric categories by their S3 Tables name. Basic storage metrics are always on. */
const METRIC_MEMBERS = {
  storage: 'StorageMetrics',
  activity: 'ActivityMetrics',
  maintenance: 'MaintenanceMetrics',
} as const;
type TableMetricCategory = keyof typeof METRIC_MEMBERS;
const METRIC_CATEGORIES = Object.keys(METRIC_MEMBERS) as [
  TableMetricCategory,
  ...TableMetricCategory[],
];

const tableBucketNameSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/);

export const tableDashboardSettingsSchema = z.object({
  isEnabled: z.boolean(),
  scope: z
    .object({
      mode: z.enum(['all', 'include', 'exclude']),
      tableBuckets: z.array(tableBucketNameSchema).max(MAX_SCOPE_BUCKETS),
    })
    // S3 Tables refuses an include or exclude list without a table bucket or Region
    .refine(({ mode, tableBuckets }) => mode === 'all' || tableBuckets.length > 0, {
      message: 'Name at least one table bucket',
    }),
  metricCategories: z.array(z.enum(METRIC_CATEGORIES)),
  isCloudWatchPublished: z.boolean(),
  /** The metrics export to a general purpose bucket. */
  metricsExport: exportSchema.nullable(),
  /** The metrics export to the AWS managed aws-s3 table bucket. */
  tableExport: tableExportSchema.nullable(),
});

/** The part of an S3 Storage Lens for Tables configuration that the dashboard form edits. */
export type TableDashboardSettings = z.infer<typeof tableDashboardSettingsSchema>;

function toTableBucketName(arn: string): string {
  const index = arn.indexOf(TABLE_BUCKET_ARN_MARKER);
  return index < 0 ? arn : arn.slice(index + TABLE_BUCKET_ARN_MARKER.length);
}

function readScope({ include, exclude }: StorageLensConfiguration) {
  if (include?.tableBuckets?.length) {
    return { mode: 'include' as const, tableBuckets: include.tableBuckets.map(toTableBucketName) };
  }
  if (exclude?.tableBuckets?.length) {
    return { mode: 'exclude' as const, tableBuckets: exclude.tableBuckets.map(toTableBucketName) };
  }
  return { mode: 'all' as const, tableBuckets: [] };
}

function readEncryption(encryption: EncryptionConfiguration | undefined): TableExport {
  if (encryption?.sseAlgorithm === 'aws:kms') {
    const { kmsKeyArn } = encryption;
    return { encryption: 'SSE-KMS', ...(kmsKeyArn ? { kmsKeyArn } : {}) };
  }
  return { encryption: encryption?.sseAlgorithm === 'AES256' ? 'SSE-S3' : 'none' };
}

function readExport(destination: S3BucketDestination | undefined): MetricsExport | null {
  if (!destination) return null;
  const { prefix } = destination;
  return {
    format: destination.format === 'Parquet' ? 'Parquet' : 'CSV',
    bucketName: toBucketName(destination.arn ?? ''),
    ...(prefix ? { prefix } : {}),
    ...readEncryption(destination.encryption),
  };
}

export function readTableDashboardSettings(
  configuration: StorageLensConfiguration,
): TableDashboardSettings {
  const { dataExport } = configuration;
  const tableDestination = dataExport?.storageLensTableDestination;
  return {
    isEnabled: configuration.isEnabled ?? false,
    scope: readScope(configuration),
    metricCategories: METRIC_CATEGORIES.filter((category) =>
      configuration.advancedMetricsCategories?.includes(METRIC_MEMBERS[category]),
    ),
    isCloudWatchPublished: dataExport?.cloudWatchMetrics?.isEnabled ?? false,
    metricsExport: readExport(dataExport?.s3BucketDestination),
    tableExport: tableDestination?.isEnabled ? readEncryption(tableDestination.encryption) : null,
  };
}

function toEncryption({ encryption, kmsKeyArn }: TableExport): EncryptionConfiguration | undefined {
  if (encryption === 'SSE-KMS') return { sseAlgorithm: 'aws:kms', kmsKeyArn };
  return encryption === 'SSE-S3' ? { sseAlgorithm: 'AES256' } : undefined;
}

function toBucketDestination(
  metricsExport: MetricsExport | null,
  accountId: string,
  existing: S3BucketDestination | undefined,
): S3BucketDestination | undefined {
  if (!metricsExport) return undefined;
  const arn = toBucketArn(metricsExport.bucketName);
  // The bucket can belong to another account, which the form neither shows nor changes
  const isSameBucket = existing?.arn === arn;
  return {
    format: metricsExport.format,
    outputSchemaVersion: 'V_1',
    accountId: isSameBucket ? existing.accountId : accountId,
    arn,
    prefix: metricsExport.prefix || undefined,
    encryption: toEncryption(metricsExport),
  };
}

function toTableDestination(
  tableExport: TableExport | null,
): StorageLensTableDestination | undefined {
  return tableExport ? { isEnabled: true, encryption: toEncryption(tableExport) } : undefined;
}

interface TableConfigurationTarget {
  id: string;
  accountId: string;
  region: string;
  /** The stored configuration. Parts the form doesn't know, such as Regions, stay as they are. */
  existing?: StorageLensConfiguration;
}

function toScope(
  { mode, tableBuckets }: TableDashboardSettings['scope'],
  { accountId, region, existing }: TableConfigurationTarget,
): Pick<StorageLensConfiguration, 'include' | 'exclude'> {
  const storedArns = [
    ...(existing?.include?.tableBuckets ?? []),
    ...(existing?.exclude?.tableBuckets ?? []),
  ];
  // The form names table buckets without their Region and account, so a stored one keeps its ARN
  const arns = tableBuckets.map(
    (name) =>
      storedArns.find((arn) => toTableBucketName(arn) === name) ??
      `arn:aws:s3tables:${region}:${accountId}${TABLE_BUCKET_ARN_MARKER}${name}`,
  );
  const withRegions = (scope: StorageLensScope | undefined): StorageLensScope | undefined =>
    scope?.regions?.length ? { regions: scope.regions } : undefined;
  // A configuration takes either include or exclude
  if (mode === 'include') {
    return {
      include: { regions: existing?.include?.regions, tableBuckets: arns },
      exclude: undefined,
    };
  }
  if (mode === 'exclude') {
    return {
      include: undefined,
      exclude: { regions: existing?.exclude?.regions, tableBuckets: arns },
    };
  }
  return { include: withRegions(existing?.include), exclude: withRegions(existing?.exclude) };
}

/**
 * The configuration with the settings. Each setting that is the same as the stored one keeps its
 * stored form, with the parts that the settings don't show.
 */
export function toTableStorageLensConfiguration(
  settings: TableDashboardSettings,
  target: TableConfigurationTarget,
): StorageLensConfiguration {
  const { id, accountId, existing } = target;
  const stored = existing && readTableDashboardSettings(existing);
  /** The stored part when the setting is unchanged, otherwise a new one. */
  function keepOr<Part>(
    setting: keyof TableDashboardSettings,
    storedPart: Part | undefined,
    build: () => Part | undefined,
  ): Part | undefined {
    const isUnchanged = stored && isDeepStrictEqual(settings[setting], stored[setting]);
    return isUnchanged ? storedPart : build();
  }

  const storedExport = existing?.dataExport;
  const dataExport: StorageLensDataExport = {
    cloudWatchMetrics: keepOr('isCloudWatchPublished', storedExport?.cloudWatchMetrics, () =>
      settings.isCloudWatchPublished ? { isEnabled: true } : undefined,
    ),
    s3BucketDestination: keepOr('metricsExport', storedExport?.s3BucketDestination, () =>
      toBucketDestination(settings.metricsExport, accountId, storedExport?.s3BucketDestination),
    ),
    storageLensTableDestination: keepOr(
      'tableExport',
      storedExport?.storageLensTableDestination,
      () => toTableDestination(settings.tableExport),
    ),
  };
  return {
    ...existing,
    // Read-only: S3 Tables sets it
    storageLensArn: undefined,
    id,
    isEnabled: settings.isEnabled,
    advancedMetricsCategories: keepOr('metricCategories', existing?.advancedMetricsCategories, () =>
      settings.metricCategories.map((category) => METRIC_MEMBERS[category]),
    ),
    ...keepOr('scope', {}, () => toScope(settings.scope, target)),
    // A data export needs at least one destination, so a dashboard without any has none
    dataExport: Object.values(dataExport).some(Boolean) ? dataExport : undefined,
  };
}
