import type {
  AccountLevel,
  BucketLevel,
  PrefixLevel,
  S3BucketDestination,
  StorageLensConfiguration,
  StorageLensDataExportEncryption,
  StorageLensGroupLevel,
  StorageLensTableDestination,
} from '@aws-sdk/client-s3-control';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';

const BUCKET_ARN_PREFIX = 'arn:aws:s3:::';
export const MAX_SCOPE_BUCKETS = 50;
const MAX_PREFIX_DEPTH = 10;
const MAX_PERCENTAGE = 100;
const MAX_STORAGE_LENS_GROUPS = 50;
const GROUP_ARN_MARKER = ':storage-lens-group/';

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

/** The name rules of S3 Storage Lens and S3 Storage Lens for Tables dashboards. */
export const dashboardNameSchema = z.string().regex(/^[A-Za-z0-9._-]{1,64}$/);

/** The name rules of CreateStorageLensGroup. */
export const storageLensGroupNameSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,64}$/, 'Use up to 64 letters, digits, hyphens and underscores.');

const encryptionFields = {
  encryption: z.enum(['none', 'SSE-S3', 'SSE-KMS']),
  kmsKeyArn: z.string().min(1).optional(),
};

function hasKeyWhenNeeded({ encryption, kmsKeyArn }: { encryption: string; kmsKeyArn?: string }) {
  return encryption !== 'SSE-KMS' || Boolean(kmsKeyArn);
}
const KEY_REQUIRED = { message: 'SSE-KMS needs a key' };

export const exportSchema = z
  .object({
    format: z.enum(['CSV', 'Parquet']),
    bucketName: bucketNameSchema,
    prefix: z.string().optional(),
    ...encryptionFields,
  })
  .refine(hasKeyWhenNeeded, KEY_REQUIRED);

/** A table bucket destination: AWS keeps the report in its own aws-s3 table bucket. */
export const tableExportSchema = z.object(encryptionFields).refine(hasKeyWhenNeeded, KEY_REQUIRED);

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
  storageLensGroups: z
    .object({
      mode: z.enum(['all', 'include', 'exclude']),
      names: z.array(storageLensGroupNameSchema).max(MAX_STORAGE_LENS_GROUPS),
    })
    .refine(({ mode, names }) => mode === 'all' || names.length > 0, {
      message: 'Name at least one Storage Lens group',
    })
    .nullable(),
  isCloudWatchPublished: z.boolean(),
  /** The default metrics report to a general purpose bucket. */
  metricsExport: exportSchema.nullable(),
  /** The default metrics report to a table bucket. */
  tableExport: tableExportSchema.nullable(),
  expandedPrefixesExport: z
    .object({ bucket: exportSchema.nullable(), table: tableExportSchema.nullable() })
    .refine(({ bucket, table }) => bucket !== null || table !== null, {
      message: 'Choose a destination for the expanded prefixes metrics report',
    })
    .nullable(),
});

/** The part of a Storage Lens configuration that the dashboard form edits. */
export type DashboardSettings = z.infer<typeof dashboardSettingsSchema>;
export type MetricsExport = NonNullable<DashboardSettings['metricsExport']>;
export type TableExport = NonNullable<DashboardSettings['tableExport']>;
type StorageLensGroups = NonNullable<DashboardSettings['storageLensGroups']>;

export function toBucketName(arn: string): string {
  return arn.startsWith(BUCKET_ARN_PREFIX) ? arn.slice(BUCKET_ARN_PREFIX.length) : arn;
}

export function toBucketArn(name: string): string {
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

function readEncryption(encryption: StorageLensDataExportEncryption | undefined): TableExport {
  const kmsKeyArn = encryption?.SSEKMS?.KeyId;
  if (kmsKeyArn) return { encryption: 'SSE-KMS', kmsKeyArn };
  return { encryption: encryption?.SSES3 ? 'SSE-S3' : 'none' };
}

function readExport(destination: S3BucketDestination | undefined): MetricsExport | null {
  if (!destination) return null;
  const { Prefix } = destination;
  return {
    format: destination.Format === 'Parquet' ? 'Parquet' : 'CSV',
    bucketName: toBucketName(destination.Arn ?? ''),
    ...(Prefix ? { prefix: Prefix } : {}),
    ...readEncryption(destination.Encryption),
  };
}

function readTableExport(destination: StorageLensTableDestination | undefined): TableExport | null {
  return destination?.IsEnabled ? readEncryption(destination.Encryption) : null;
}

function toGroupName(arn: string): string {
  const index = arn.indexOf(GROUP_ARN_MARKER);
  return index < 0 ? arn : arn.slice(index + GROUP_ARN_MARKER.length);
}

function readStorageLensGroups(level: StorageLensGroupLevel | undefined): StorageLensGroups | null {
  if (!level) return null;
  const { Include, Exclude } = level.SelectionCriteria ?? {};
  if (Include?.length) return { mode: 'include', names: Include.map(toGroupName) };
  if (Exclude?.length) return { mode: 'exclude', names: Exclude.map(toGroupName) };
  return { mode: 'all', names: [] };
}

export function readDashboardSettings(configuration: StorageLensConfiguration): DashboardSettings {
  const bucketLevel = configuration.AccountLevel?.BucketLevel;
  const prefixMetrics = bucketLevel?.PrefixLevel?.StorageMetrics;
  const criteria = prefixMetrics?.SelectionCriteria;
  const expanded = configuration.ExpandedPrefixesDataExport;
  const expandedBucket = readExport(expanded?.S3BucketDestination);
  const expandedTable = readTableExport(expanded?.StorageLensTableDestination);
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
    storageLensGroups: readStorageLensGroups(configuration.AccountLevel?.StorageLensGroupLevel),
    isCloudWatchPublished: configuration.DataExport?.CloudWatchMetrics?.IsEnabled ?? false,
    metricsExport: readExport(configuration.DataExport?.S3BucketDestination),
    tableExport: readTableExport(configuration.DataExport?.StorageLensTableDestination),
    expandedPrefixesExport:
      expandedBucket || expandedTable ? { bucket: expandedBucket, table: expandedTable } : null,
  };
}

function toExportEncryption({
  encryption,
  kmsKeyArn,
}: TableExport): StorageLensDataExportEncryption | undefined {
  if (encryption === 'SSE-KMS') return { SSEKMS: { KeyId: kmsKeyArn } };
  return encryption === 'SSE-S3' ? { SSES3: {} } : undefined;
}

/** The form edits only a part of a destination: what it doesn't know stays as it is stored. */
function toBucketDestination(
  metricsExport: MetricsExport | null,
  accountId: string,
  existing: S3BucketDestination | undefined,
): S3BucketDestination | undefined {
  if (!metricsExport) return undefined;
  const Arn = toBucketArn(metricsExport.bucketName);
  // The bucket can belong to another account, which the form neither shows nor changes
  const isSameBucket = existing?.Arn === Arn;
  return {
    Format: metricsExport.format,
    OutputSchemaVersion: 'V_1',
    AccountId: isSameBucket ? existing.AccountId : accountId,
    Arn,
    Prefix: metricsExport.prefix || undefined,
    Encryption: toExportEncryption(metricsExport),
  };
}

function toTableDestination(
  tableExport: TableExport | null,
): StorageLensTableDestination | undefined {
  return tableExport ? { IsEnabled: true, Encryption: toExportEncryption(tableExport) } : undefined;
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
  region: string;
  /** The stored configuration. Parts the form doesn't know, such as Regions, stay as they are. */
  existing?: StorageLensConfiguration;
}

function toGroupLevel(
  groups: StorageLensGroups | null,
  { accountId, region, existing }: ConfigurationTarget,
): StorageLensGroupLevel | undefined {
  if (!groups) return undefined;
  const { Include = [], Exclude = [] } =
    existing?.AccountLevel?.StorageLensGroupLevel?.SelectionCriteria ?? {};
  const storedArns = [...Include, ...Exclude];
  // The form names groups without their Region and account, so a stored group keeps its ARN
  const arns = groups.names.map(
    (name) =>
      storedArns.find((arn) => toGroupName(arn) === name) ??
      `arn:aws:s3:${region}:${accountId}${GROUP_ARN_MARKER}${name}`,
  );
  if (groups.mode === 'include') return { SelectionCriteria: { Include: arns } };
  if (groups.mode === 'exclude') return { SelectionCriteria: { Exclude: arns } };
  return {};
}

function toPrefixLevel(
  prefixAggregation: DashboardSettings['prefixAggregation'],
): PrefixLevel | undefined {
  if (!prefixAggregation) return undefined;
  return {
    StorageMetrics: {
      IsEnabled: true,
      SelectionCriteria: {
        Delimiter: prefixAggregation.delimiter,
        MaxDepth: prefixAggregation.maxDepth,
        MinStorageBytesPercentage: prefixAggregation.minStoragePercentage,
      },
    },
  };
}

/**
 * The configuration with the settings. Each setting that is the same as the stored one keeps its
 * stored form, with the parts that the settings don't show.
 */
export function toStorageLensConfiguration(
  settings: DashboardSettings,
  target: ConfigurationTarget,
): StorageLensConfiguration {
  const { id, accountId, existing } = target;
  const stored = existing && readDashboardSettings(existing);
  /** The stored part when the setting is unchanged, otherwise a new one. */
  function keepOr<Part>(
    setting: keyof DashboardSettings,
    storedPart: Part | undefined,
    build: () => Part | undefined,
  ): Part | undefined {
    const isUnchanged = stored && isDeepStrictEqual(settings[setting], stored[setting]);
    return isUnchanged ? storedPart : build();
  }

  const { prefixAggregation, expandedPrefixesExport: expanded } = settings;
  const { AccountLevel: accountLevel, DataExport: dataExport } = existing ?? {};
  const storedExpanded = existing?.ExpandedPrefixesDataExport;
  const metrics = keepOr('metricCategories', {}, () => toMetricMembers(settings.metricCategories));
  return {
    ...existing,
    Id: id,
    IsEnabled: settings.isEnabled,
    ...keepOr('scope', {}, () => toScope(settings.scope, existing ?? {})),
    AccountLevel: {
      ...accountLevel,
      ...metrics,
      StorageLensGroupLevel: keepOr('storageLensGroups', accountLevel?.StorageLensGroupLevel, () =>
        toGroupLevel(settings.storageLensGroups, target),
      ),
      BucketLevel: {
        ...accountLevel?.BucketLevel,
        ...metrics,
        PrefixLevel: keepOr('prefixAggregation', accountLevel?.BucketLevel?.PrefixLevel, () =>
          toPrefixLevel(prefixAggregation),
        ),
      },
    },
    DataExport: {
      ...dataExport,
      CloudWatchMetrics: keepOr('isCloudWatchPublished', dataExport?.CloudWatchMetrics, () =>
        settings.isCloudWatchPublished ? { IsEnabled: true } : undefined,
      ),
      S3BucketDestination: keepOr('metricsExport', dataExport?.S3BucketDestination, () =>
        toBucketDestination(settings.metricsExport, accountId, dataExport?.S3BucketDestination),
      ),
      StorageLensTableDestination: keepOr(
        'tableExport',
        dataExport?.StorageLensTableDestination,
        () => toTableDestination(settings.tableExport),
      ),
    },
    ExpandedPrefixesDataExport: keepOr('expandedPrefixesExport', storedExpanded, () =>
      expanded
        ? {
            S3BucketDestination: toBucketDestination(
              expanded.bucket,
              accountId,
              storedExpanded?.S3BucketDestination,
            ),
            StorageLensTableDestination: toTableDestination(expanded.table),
          }
        : undefined,
    ),
  };
}
