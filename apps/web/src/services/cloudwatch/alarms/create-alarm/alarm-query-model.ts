import {
  buildInsightsSql,
  createInsightsQuery,
  validateInsightsQuery,
  type InsightsQuery,
} from '../../metrics/query-studio/metrics-insights-sql';
import type { MetricExpressionQuery } from '../../metrics/metrics-types';

/** The ID PutMetricAlarm gets for the query, as in the console. */
export const ALARM_QUERY_ID = 'q1';
/** The longest expression a metric data query takes. */
export const MAX_ALARM_QUERY_LENGTH = 2048;
const MAX_LABEL_LENGTH = 255;
const SELECT_PATTERN = /^\s*SELECT\s/i;
// GROUP BY outside quoted names and strings makes each group its own series
const QUOTED_TEXT = /'(?:[^']|'')*'|"(?:[^"]|"")*"/g;
const GROUP_BY_PATTERN = /\bGROUP\s+BY\b/i;

export type QueryEditorMode = 'builder' | 'editor';

/** The Metrics Insights query of an alarm, as the wizard edits it. */
export interface AlarmQueryValues {
  mode: QueryEditorMode;
  builder: InsightsQuery;
  /** The SQL editor's text. */
  sql: string;
  label: string;
}

export interface AlarmQueryErrors {
  queryNamespace?: string;
  queryMetricName?: string;
  queryLimit?: string;
  sql?: string;
  queryLabel?: string;
}

export function createAlarmQueryValues(): AlarmQueryValues {
  return { mode: 'builder', builder: createInsightsQuery(), sql: '', label: '' };
}

/** An alarm's query opens in the editor: the builder cannot read SQL. */
export function alarmQueryValuesFrom(query: { query: string; label: string | null }) {
  return {
    ...createAlarmQueryValues(),
    mode: 'editor' as const,
    sql: query.query,
    label: query.label ?? '',
  };
}

/** The SQL the alarm runs: the builder's statement or the editor's text. */
export function alarmQuerySql(values: AlarmQueryValues): string {
  return values.mode === 'builder' ? buildInsightsSql(values.builder) : values.sql.trim();
}

/** True when the query returns one series per group, each graded on its own. */
export function isGroupedQuery(sql: string): boolean {
  return GROUP_BY_PATTERN.test(sql.replace(QUOTED_TEXT, ' '));
}

export function validateAlarmQuery(values: AlarmQueryValues): AlarmQueryErrors {
  const errors: AlarmQueryErrors = {};
  if (values.mode === 'builder') {
    const builderErrors = validateInsightsQuery(values.builder);
    errors.queryNamespace = builderErrors.namespace;
    errors.queryMetricName = builderErrors.metricName;
    errors.queryLimit = builderErrors.limit;
  } else {
    const sql = values.sql.trim();
    if (sql === '') {
      errors.sql = 'Enter a query.';
    } else if (!SELECT_PATTERN.test(sql)) {
      errors.sql = 'Enter a Metrics Insights query that starts with SELECT.';
    } else if (sql.length > MAX_ALARM_QUERY_LENGTH) {
      errors.sql = `Queries can have up to ${MAX_ALARM_QUERY_LENGTH.toLocaleString('en-US')} characters.`;
    }
  }
  if (values.label.length > MAX_LABEL_LENGTH) {
    errors.queryLabel = `Labels can be up to ${MAX_LABEL_LENGTH} characters long.`;
  }
  return errors;
}

/** Whether the builder has enough to graph: a namespace and a metric. */
function isGraphable(values: AlarmQueryValues): boolean {
  if (values.mode === 'editor') return SELECT_PATTERN.test(values.sql);
  return values.builder.namespace !== '' && values.builder.metricName !== '';
}

/**
 * The query the preview and the alarm page graph. One series is named by its label or SQL, as a
 * math series by its expression. The groups of a GROUP BY query keep their values as names: a
 * label would name every group the same.
 */
export function alarmQueryGraph(
  sql: string,
  label: string,
  period: number,
): MetricExpressionQuery[] {
  const seriesLabel = isGroupedQuery(sql) ? undefined : label.trim() || sql;
  return [{ id: ALARM_QUERY_ID, expression: sql, period, label: seriesLabel }];
}

export function previewQueries(values: AlarmQueryValues, period: number): MetricExpressionQuery[] {
  return isGraphable(values) ? alarmQueryGraph(alarmQuerySql(values), values.label, period) : [];
}
