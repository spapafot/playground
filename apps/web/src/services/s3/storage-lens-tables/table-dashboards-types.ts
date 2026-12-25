import type { TagMap } from '../s3-types';
import type { MetricsExport, ScopeMode, TableExport } from '../storage-lens/storage-lens-types';

/** The advanced metric categories. Every dashboard collects the basic storage metrics. */
export type TableMetricCategory = 'storage' | 'activity' | 'maintenance';

export interface TableDashboardSettings {
  isEnabled: boolean;
  scope: { mode: ScopeMode; tableBuckets: string[] };
  metricCategories: TableMetricCategory[];
  isCloudWatchPublished: boolean;
  /** The metrics export to a general purpose bucket. */
  metricsExport: MetricsExport | null;
  /** The metrics export to the AWS managed aws-s3 table bucket. */
  tableExport: TableExport | null;
}

export interface TableDashboard {
  name: string;
  arn: string;
  settings: TableDashboardSettings;
  tags: TagMap;
}

export interface TableDashboardChange {
  settings: TableDashboardSettings;
  /** The settings that the page was opened with. */
  loaded: TableDashboardSettings;
}
