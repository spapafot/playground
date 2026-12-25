import { wholeNumberError } from '../shared/whole-number';
import type {
  DashboardSettings,
  ExportEncryption,
  ExportFormat,
  MetricCategory,
  MetricsExport,
  ScopeMode,
  StorageLensGroups,
  TableExport,
} from './storage-lens-types';

const DASHBOARD_NAME_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
export const STORAGE_LENS_GROUP_NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
export const MAX_SCOPE_BUCKETS = 50;
export const MAX_STORAGE_LENS_GROUPS = 50;
export const PREFIX_DEPTH_RANGE = { min: 1, max: 10 };
export const PREFIX_THRESHOLD_RANGE = { min: 1, max: 100 };
const DEFAULT_DELIMITER = '/';
const DEFAULT_PREFIX_DEPTH = '5';
const DEFAULT_PREFIX_THRESHOLD = '1';

export type StorageLensTier = 'free' | 'advanced';

export const TIER_LABELS: Record<StorageLensTier, string> = {
  free: 'Free tier',
  advanced: 'Advanced tier',
};

/** How the scope of a dashboard names its buckets: general purpose buckets or table buckets. */
export interface ScopeWording {
  /** "bucket" or "table bucket". */
  singular: string;
  /** "buckets" or "table buckets". */
  plural: string;
  /** "Buckets" or "Table buckets". */
  title: string;
  modes: Record<ScopeMode, string>;
}

function scopeWording(singular: string): ScopeWording {
  const plural = `${singular}s`;
  return {
    singular,
    plural,
    title: `${plural.charAt(0).toUpperCase()}${plural.slice(1)}`,
    modes: {
      all: `Include all ${plural}`,
      include: `Include specific ${plural}`,
      exclude: `Exclude specific ${plural}`,
    },
  };
}

export const BUCKET_SCOPE = scopeWording('bucket');
export const TABLE_BUCKET_SCOPE = scopeWording('table bucket');

export const METRIC_CATEGORY_LABELS: Record<MetricCategory, string> = {
  activity: 'Activity metrics',
  detailedStatusCodes: 'Detailed status code metrics',
  costOptimization: 'Cost optimization metrics',
  dataProtection: 'Data protection metrics',
  performance: 'Performance metrics',
};
export const METRIC_CATEGORIES = Object.keys(METRIC_CATEGORY_LABELS) as MetricCategory[];

export const EXPORT_ENCRYPTION_LABELS: Record<ExportEncryption, string> = {
  none: "Don't specify an encryption key",
  'SSE-S3': 'Amazon S3 managed keys (SSE-S3)',
  'SSE-KMS': 'AWS Key Management Service keys (SSE-KMS)',
};

export type ReportBucketType = 'general' | 'table';

/** One metrics report: the default one or the expanded prefixes one. */
export interface ReportFormValues {
  isEnabled: boolean;
  bucketType: ReportBucketType;
  format: ExportFormat;
  bucket: string;
  prefix: string;
  encryption: ExportEncryption;
  keyArn: string;
  /**
   * The table bucket export that is stored next to the one to a general purpose bucket. The form
   * edits one destination, so this one goes back as it was.
   */
  otherTableExport: TableExport | null;
}

export const REPORT_BUCKET_TYPE_LABELS: Record<ReportBucketType, string> = {
  general: 'General purpose bucket',
  table: 'Table bucket',
};

export type GroupFilter = 'include' | 'exclude';

export const GROUP_FILTER_LABELS: Record<GroupFilter, string> = {
  include: 'Include Storage Lens groups',
  exclude: 'Exclude Storage Lens groups',
};

/** The form as typed: numbers stay text until the form is sent. */
export interface DashboardFormValues {
  isEnabled: boolean;
  scopeMode: ScopeMode;
  scopeBuckets: string[];
  tier: StorageLensTier;
  metricCategories: MetricCategory[];
  hasPrefixAggregation: boolean;
  delimiter: string;
  prefixDepth: string;
  prefixThreshold: string;
  hasGroupAggregation: boolean;
  groupFilter: GroupFilter;
  includesAllGroups: boolean;
  groupNames: string[];
  isCloudWatchPublished: boolean;
  defaultReport: ReportFormValues;
  expandedReport: ReportFormValues;
}

export interface DashboardFormErrors {
  scopeBuckets?: string;
  metricCategories?: string;
  delimiter?: string;
  prefixDepth?: string;
  prefixThreshold?: string;
  groupNames?: string;
  exportBucket?: string;
  exportKeyArn?: string;
  expandedBucket?: string;
  expandedKeyArn?: string;
}

export const EMPTY_REPORT: ReportFormValues = {
  isEnabled: false,
  bucketType: 'general',
  format: 'CSV',
  bucket: '',
  prefix: '',
  encryption: 'none',
  keyArn: '',
  otherTableExport: null,
};

export const EMPTY_DASHBOARD_FORM: DashboardFormValues = {
  isEnabled: true,
  scopeMode: 'all',
  scopeBuckets: [],
  tier: 'free',
  metricCategories: METRIC_CATEGORIES,
  hasPrefixAggregation: false,
  delimiter: DEFAULT_DELIMITER,
  prefixDepth: DEFAULT_PREFIX_DEPTH,
  prefixThreshold: DEFAULT_PREFIX_THRESHOLD,
  hasGroupAggregation: false,
  groupFilter: 'include',
  includesAllGroups: false,
  groupNames: [],
  isCloudWatchPublished: false,
  defaultReport: EMPTY_REPORT,
  expandedReport: EMPTY_REPORT,
};

export function dashboardNameError(name: string): string | undefined {
  return DASHBOARD_NAME_PATTERN.test(name)
    ? undefined
    : 'Enter up to 64 letters, digits, hyphens, periods and underscores.';
}

/** Any advanced feature makes a dashboard an advanced one. */
export function tierOf(settings: DashboardSettings): StorageLensTier {
  const { metricCategories, prefixAggregation, isCloudWatchPublished } = settings;
  const { storageLensGroups, expandedPrefixesExport } = settings;
  const hasAdvancedFeature =
    metricCategories.length > 0 ||
    prefixAggregation ||
    storageLensGroups ||
    isCloudWatchPublished ||
    expandedPrefixesExport;
  return hasAdvancedFeature ? 'advanced' : 'free';
}

/** The form edits one destination per report, as the console does, and keeps the other one. */
export function toReportForm(
  bucket: MetricsExport | null,
  table: TableExport | null,
): ReportFormValues {
  if (bucket) {
    return {
      isEnabled: true,
      bucketType: 'general',
      format: bucket.format,
      bucket: bucket.bucketName,
      prefix: bucket.prefix ?? '',
      encryption: bucket.encryption,
      keyArn: bucket.kmsKeyArn ?? '',
      otherTableExport: table,
    };
  }
  if (!table) return EMPTY_REPORT;
  return {
    ...EMPTY_REPORT,
    isEnabled: true,
    bucketType: 'table',
    encryption: table.encryption,
    keyArn: table.kmsKeyArn ?? '',
  };
}

function toGroupForm(groups: StorageLensGroups | null): Partial<DashboardFormValues> {
  if (!groups) return {};
  return {
    hasGroupAggregation: true,
    groupFilter: groups.mode === 'exclude' ? 'exclude' : 'include',
    includesAllGroups: groups.mode === 'all',
    groupNames: groups.names,
  };
}

export function toFormValues(settings: DashboardSettings): DashboardFormValues {
  const { scope, metricCategories, prefixAggregation, expandedPrefixesExport } = settings;
  const tier = tierOf(settings);
  return {
    ...EMPTY_DASHBOARD_FORM,
    isEnabled: settings.isEnabled,
    scopeMode: scope.mode,
    scopeBuckets: scope.buckets,
    tier,
    ...(tier === 'advanced' ? { metricCategories } : {}),
    isCloudWatchPublished: settings.isCloudWatchPublished,
    ...(prefixAggregation
      ? {
          hasPrefixAggregation: true,
          delimiter: prefixAggregation.delimiter,
          prefixDepth: String(prefixAggregation.maxDepth),
          prefixThreshold: String(prefixAggregation.minStoragePercentage),
        }
      : {}),
    ...toGroupForm(settings.storageLensGroups),
    defaultReport: toReportForm(settings.metricsExport, settings.tableExport),
    expandedReport: toReportForm(
      expandedPrefixesExport?.bucket ?? null,
      expandedPrefixesExport?.table ?? null,
    ),
  };
}

export function scopeError(
  mode: ScopeMode,
  bucketNames: readonly string[],
  wording: ScopeWording,
): string | undefined {
  if (mode === 'all') return undefined;
  if (bucketNames.length === 0) return `Choose at least one ${wording.singular}.`;
  return bucketNames.length > MAX_SCOPE_BUCKETS
    ? `Choose up to ${MAX_SCOPE_BUCKETS} ${wording.plural}.`
    : undefined;
}

function groupNamesError({ groupNames }: DashboardFormValues): string | undefined {
  if (groupNames.length === 0) return 'Enter at least one Storage Lens group.';
  if (groupNames.length > MAX_STORAGE_LENS_GROUPS) {
    return `Enter up to ${MAX_STORAGE_LENS_GROUPS} Storage Lens groups.`;
  }
  return groupNames.every((name) => STORAGE_LENS_GROUP_NAME_PATTERN.test(name))
    ? undefined
    : 'Group names have up to 64 letters, digits, hyphens and underscores.';
}

export function reportErrors(report: ReportFormValues): { bucket?: string; keyArn?: string } {
  if (!report.isEnabled) return {};
  return {
    bucket:
      report.bucketType === 'general' && !report.bucket
        ? 'Choose a destination bucket.'
        : undefined,
    keyArn:
      report.encryption === 'SSE-KMS' && !report.keyArn.trim()
        ? 'Choose an AWS KMS key.'
        : undefined,
  };
}

function advancedErrors(form: DashboardFormValues): DashboardFormErrors {
  if (form.tier === 'free') return {};
  const hasFeature =
    form.metricCategories.length > 0 ||
    form.hasPrefixAggregation ||
    form.hasGroupAggregation ||
    form.isCloudWatchPublished ||
    form.expandedReport.isEnabled;
  const expanded = reportErrors(form.expandedReport);
  return {
    ...(hasFeature ? {} : { metricCategories: 'Choose at least one category of metrics.' }),
    ...(form.hasPrefixAggregation
      ? {
          delimiter: form.delimiter.length === 1 ? undefined : 'Enter one character.',
          prefixDepth: wholeNumberError(form.prefixDepth, PREFIX_DEPTH_RANGE),
          prefixThreshold: wholeNumberError(form.prefixThreshold, PREFIX_THRESHOLD_RANGE),
        }
      : {}),
    ...(form.hasGroupAggregation && !(form.groupFilter === 'include' && form.includesAllGroups)
      ? { groupNames: groupNamesError(form) }
      : {}),
    expandedBucket: expanded.bucket,
    expandedKeyArn: expanded.keyArn,
  };
}

export function validateDashboardForm(form: DashboardFormValues): DashboardFormErrors {
  const defaultReport = reportErrors(form.defaultReport);
  return {
    scopeBuckets: scopeError(form.scopeMode, form.scopeBuckets, BUCKET_SCOPE),
    ...advancedErrors(form),
    exportBucket: defaultReport.bucket,
    exportKeyArn: defaultReport.keyArn,
  };
}

export function toReport(report: ReportFormValues): {
  bucket: MetricsExport | null;
  table: TableExport | null;
} | null {
  if (!report.isEnabled) return null;
  const encryption: TableExport = {
    encryption: report.encryption,
    ...(report.encryption === 'SSE-KMS' ? { kmsKeyArn: report.keyArn.trim() } : {}),
  };
  if (report.bucketType === 'table') return { bucket: null, table: encryption };
  const prefix = report.prefix.trim();
  return {
    bucket: {
      format: report.format,
      bucketName: report.bucket,
      ...(prefix ? { prefix } : {}),
      ...encryption,
    },
    table: report.otherTableExport,
  };
}

function toStorageLensGroups(form: DashboardFormValues): StorageLensGroups | null {
  if (!form.hasGroupAggregation) return null;
  if (form.groupFilter === 'include' && form.includesAllGroups) return { mode: 'all', names: [] };
  return { mode: form.groupFilter, names: form.groupNames };
}

/** The settings of a valid form. The free tier drops the choices of the advanced one. */
export function toDashboardSettings(form: DashboardFormValues): DashboardSettings {
  const isAdvanced = form.tier === 'advanced';
  const defaultReport = toReport(form.defaultReport);
  return {
    isEnabled: form.isEnabled,
    scope: {
      mode: form.scopeMode,
      buckets: form.scopeMode === 'all' ? [] : form.scopeBuckets,
    },
    metricCategories: isAdvanced ? form.metricCategories : [],
    prefixAggregation:
      isAdvanced && form.hasPrefixAggregation
        ? {
            delimiter: form.delimiter,
            maxDepth: Number(form.prefixDepth),
            minStoragePercentage: Number(form.prefixThreshold),
          }
        : null,
    storageLensGroups: isAdvanced ? toStorageLensGroups(form) : null,
    isCloudWatchPublished: isAdvanced && form.isCloudWatchPublished,
    metricsExport: defaultReport?.bucket ?? null,
    tableExport: defaultReport?.table ?? null,
    expandedPrefixesExport: isAdvanced ? toReport(form.expandedReport) : null,
  };
}
