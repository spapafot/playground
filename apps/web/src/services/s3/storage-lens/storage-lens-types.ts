import type { TagMap } from '../s3-types';

export type MetricCategory =
  'activity' | 'detailedStatusCodes' | 'costOptimization' | 'dataProtection' | 'performance';

export type ScopeMode = 'all' | 'include' | 'exclude';
export type ExportFormat = 'CSV' | 'Parquet';
export type ExportEncryption = 'none' | 'SSE-S3' | 'SSE-KMS';

/** A report to a table bucket: AWS keeps it in its own aws-s3 table bucket. */
export interface TableExport {
  encryption: ExportEncryption;
  kmsKeyArn?: string;
}

export interface MetricsExport extends TableExport {
  format: ExportFormat;
  bucketName: string;
  prefix?: string;
}

export interface StorageLensGroups {
  mode: ScopeMode;
  names: string[];
}

export interface DashboardSettings {
  isEnabled: boolean;
  scope: { mode: ScopeMode; buckets: string[] };
  /** The advanced metric categories. None means the free tier. */
  metricCategories: MetricCategory[];
  prefixAggregation: {
    delimiter: string;
    maxDepth: number;
    minStoragePercentage: number;
  } | null;
  storageLensGroups: StorageLensGroups | null;
  isCloudWatchPublished: boolean;
  /** The default metrics report to a general purpose bucket. */
  metricsExport: MetricsExport | null;
  /** The default metrics report to a table bucket. */
  tableExport: TableExport | null;
  expandedPrefixesExport: { bucket: MetricsExport | null; table: TableExport | null } | null;
}

export interface DashboardSummary {
  name: string;
  arn: string;
  homeRegion: string;
  isEnabled: boolean;
}

export interface Dashboard {
  name: string;
  arn: string;
  settings: DashboardSettings;
  tags: TagMap;
}

export interface DashboardChange {
  settings: DashboardSettings;
  /** The settings that the page was opened with. */
  loaded: DashboardSettings;
}
