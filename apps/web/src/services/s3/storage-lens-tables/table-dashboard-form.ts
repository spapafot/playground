import {
  EMPTY_REPORT,
  reportErrors,
  scopeError,
  TABLE_BUCKET_SCOPE,
  toReport,
  toReportForm,
  type ReportFormValues,
} from '../storage-lens/storage-lens-form';
import type { ScopeMode } from '../storage-lens/storage-lens-types';
import type { TableDashboardSettings, TableMetricCategory } from './table-dashboards-types';

export const TABLE_METRIC_CATEGORY_LABELS: Record<TableMetricCategory, string> = {
  storage: 'Advanced storage metrics',
  activity: 'Activity metrics',
  maintenance: 'Maintenance metrics',
};
export const TABLE_METRIC_CATEGORIES = Object.keys(
  TABLE_METRIC_CATEGORY_LABELS,
) as TableMetricCategory[];

export const TABLE_METRIC_CATEGORY_DESCRIPTIONS: Record<TableMetricCategory, string> = {
  storage:
    "Storage by Apache Iceberg file type (data, delete, metadata and manifest files) and each table's maintenance settings.",
  activity:
    'Requests by request type, bytes uploaded and downloaded, errors by status code and request latency.',
  maintenance:
    'The outcomes of compaction, unreferenced file removal and snapshot expiration, with the files each one removed and its errors.',
};

/** The form as typed. */
export interface TableDashboardFormValues {
  isEnabled: boolean;
  scopeMode: ScopeMode;
  scopeBuckets: string[];
  metricCategories: TableMetricCategory[];
  isCloudWatchPublished: boolean;
  report: ReportFormValues;
}

export interface TableDashboardFormErrors {
  scopeBuckets?: string;
  exportBucket?: string;
  exportKeyArn?: string;
}

export const EMPTY_TABLE_DASHBOARD_FORM: TableDashboardFormValues = {
  isEnabled: true,
  scopeMode: 'all',
  scopeBuckets: [],
  metricCategories: [],
  isCloudWatchPublished: false,
  report: EMPTY_REPORT,
};

export function toTableFormValues(settings: TableDashboardSettings): TableDashboardFormValues {
  return {
    isEnabled: settings.isEnabled,
    scopeMode: settings.scope.mode,
    scopeBuckets: settings.scope.tableBuckets,
    metricCategories: settings.metricCategories,
    isCloudWatchPublished: settings.isCloudWatchPublished,
    report: toReportForm(settings.metricsExport, settings.tableExport),
  };
}

export function validateTableDashboardForm(
  form: TableDashboardFormValues,
): TableDashboardFormErrors {
  const report = reportErrors(form.report);
  return {
    scopeBuckets: scopeError(form.scopeMode, form.scopeBuckets, TABLE_BUCKET_SCOPE),
    exportBucket: report.bucket,
    exportKeyArn: report.keyArn,
  };
}

/** The settings of a valid form. */
export function toTableDashboardSettings(form: TableDashboardFormValues): TableDashboardSettings {
  const report = toReport(form.report);
  return {
    isEnabled: form.isEnabled,
    scope: {
      mode: form.scopeMode,
      tableBuckets: form.scopeMode === 'all' ? [] : form.scopeBuckets,
    },
    metricCategories: TABLE_METRIC_CATEGORIES.filter((category) =>
      form.metricCategories.includes(category),
    ),
    isCloudWatchPublished: form.isCloudWatchPublished,
    metricsExport: report?.bucket ?? null,
    tableExport: report?.table ?? null,
  };
}
