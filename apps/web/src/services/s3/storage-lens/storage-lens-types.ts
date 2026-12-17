import type { TagMap } from '../s3-types';

export type MetricCategory =
  'activity' | 'detailedStatusCodes' | 'costOptimization' | 'dataProtection' | 'performance';

export type ScopeMode = 'all' | 'include' | 'exclude';
export type ExportFormat = 'CSV' | 'Parquet';
export type ExportEncryption = 'none' | 'SSE-S3' | 'SSE-KMS';

export interface MetricsExport {
  format: ExportFormat;
  bucketName: string;
  prefix?: string;
  encryption: ExportEncryption;
  kmsKeyArn?: string;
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
  isCloudWatchPublished: boolean;
  metricsExport: MetricsExport | null;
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
