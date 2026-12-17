import { wholeNumberError } from '../shared/whole-number';
import type {
  DashboardSettings,
  ExportEncryption,
  ExportFormat,
  MetricCategory,
  ScopeMode,
} from './storage-lens-types';

const DASHBOARD_NAME_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const MAX_SCOPE_BUCKETS = 50;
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

export const SCOPE_LABELS: Record<ScopeMode, string> = {
  all: 'Include all buckets',
  include: 'Include specific buckets',
  exclude: 'Exclude specific buckets',
};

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
  isCloudWatchPublished: boolean;
  hasExport: boolean;
  exportFormat: ExportFormat;
  exportBucket: string;
  exportPrefix: string;
  exportEncryption: ExportEncryption;
  exportKeyArn: string;
}

export interface DashboardFormErrors {
  scopeBuckets?: string;
  metricCategories?: string;
  delimiter?: string;
  prefixDepth?: string;
  prefixThreshold?: string;
  exportBucket?: string;
  exportKeyArn?: string;
}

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
  isCloudWatchPublished: false,
  hasExport: false,
  exportFormat: 'CSV',
  exportBucket: '',
  exportPrefix: '',
  exportEncryption: 'none',
  exportKeyArn: '',
};

export function dashboardNameError(name: string): string | undefined {
  return DASHBOARD_NAME_PATTERN.test(name)
    ? undefined
    : 'Enter up to 64 letters, digits, hyphens, periods and underscores.';
}

/** Any advanced feature makes a dashboard an advanced one. */
export function tierOf(settings: DashboardSettings): StorageLensTier {
  const { metricCategories, prefixAggregation, isCloudWatchPublished } = settings;
  return metricCategories.length > 0 || prefixAggregation || isCloudWatchPublished
    ? 'advanced'
    : 'free';
}

export function toFormValues(settings: DashboardSettings): DashboardFormValues {
  const { scope, metricCategories, prefixAggregation, metricsExport } = settings;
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
    ...(metricsExport
      ? {
          hasExport: true,
          exportFormat: metricsExport.format,
          exportBucket: metricsExport.bucketName,
          exportPrefix: metricsExport.prefix ?? '',
          exportEncryption: metricsExport.encryption,
          exportKeyArn: metricsExport.kmsKeyArn ?? '',
        }
      : {}),
  };
}

function scopeError({ scopeMode, scopeBuckets }: DashboardFormValues): string | undefined {
  if (scopeMode === 'all') return undefined;
  if (scopeBuckets.length === 0) return 'Choose at least one bucket.';
  return scopeBuckets.length > MAX_SCOPE_BUCKETS
    ? `Choose up to ${MAX_SCOPE_BUCKETS} buckets.`
    : undefined;
}

function advancedErrors(form: DashboardFormValues): DashboardFormErrors {
  if (form.tier === 'free') return {};
  const hasFeature =
    form.metricCategories.length > 0 || form.hasPrefixAggregation || form.isCloudWatchPublished;
  return {
    ...(hasFeature ? {} : { metricCategories: 'Choose at least one category of metrics.' }),
    ...(form.hasPrefixAggregation
      ? {
          delimiter: form.delimiter.length === 1 ? undefined : 'Enter one character.',
          prefixDepth: wholeNumberError(form.prefixDepth, PREFIX_DEPTH_RANGE),
          prefixThreshold: wholeNumberError(form.prefixThreshold, PREFIX_THRESHOLD_RANGE),
        }
      : {}),
  };
}

export function validateDashboardForm(form: DashboardFormValues): DashboardFormErrors {
  return {
    scopeBuckets: scopeError(form),
    ...advancedErrors(form),
    ...(form.hasExport
      ? {
          exportBucket: form.exportBucket ? undefined : 'Choose a destination bucket.',
          exportKeyArn:
            form.exportEncryption === 'SSE-KMS' && !form.exportKeyArn.trim()
              ? 'Choose an AWS KMS key.'
              : undefined,
        }
      : {}),
  };
}

/** The settings of a valid form. The free tier drops the choices of the advanced one. */
export function toDashboardSettings(form: DashboardFormValues): DashboardSettings {
  const isAdvanced = form.tier === 'advanced';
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
    isCloudWatchPublished: isAdvanced && form.isCloudWatchPublished,
    metricsExport: form.hasExport
      ? {
          format: form.exportFormat,
          bucketName: form.exportBucket,
          ...(form.exportPrefix.trim() ? { prefix: form.exportPrefix.trim() } : {}),
          encryption: form.exportEncryption,
          ...(form.exportEncryption === 'SSE-KMS' ? { kmsKeyArn: form.exportKeyArn.trim() } : {}),
        }
      : null,
  };
}
