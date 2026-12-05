import { DescribeDimensionKeysCommand, GetResourceMetricsCommand } from '@aws-sdk/client-pi';
import type { RdsContext } from '../rds-context.js';

const SERVICE_TYPE = 'RDS';
export const DB_LOAD_METRIC = 'db.load.avg';
/** The Performance Insights periods (seconds) the emulator accepts, as AWS. */
export const INSIGHTS_PERIODS = [1, 60, 300, 3600, 86400] as const;
/** The DescribeDimensionKeys groups the dashboard's tables read. */
export const TOP_DIMENSION_GROUPS = ['db.sql_tokenized', 'db.wait_event'] as const;
const TOP_KEYS_LIMIT = 10;

/** The shape every Playground route with metric data answers (see DESIGN.md "Metric graphs"). */
export interface MetricSeriesDto {
  id: string;
  label: string;
  points: { timestamp: string; value: number }[];
}

export interface DimensionKeyDto {
  dimensions: Record<string, string>;
  /** Average active sessions over the window. */
  total: number;
}

export interface InsightsWindow {
  startTime: Date;
  endTime: Date;
}

/**
 * The instance's DB load (average active sessions). The console slices it by wait event; the
 * emulator answers 501 for MetricQuery GroupBy and Filter, so this is the total as one series.
 */
export async function getDbLoad(
  context: RdsContext,
  resourceId: string,
  window: InsightsWindow & { periodSeconds: number },
): Promise<MetricSeriesDto[]> {
  const result = await context.pi().send(
    new GetResourceMetricsCommand({
      ServiceType: SERVICE_TYPE,
      Identifier: resourceId,
      StartTime: window.startTime,
      EndTime: window.endTime,
      PeriodInSeconds: window.periodSeconds,
      MetricQueries: [{ Metric: DB_LOAD_METRIC }],
    }),
  );
  return (result.MetricList ?? []).map((metric) => ({
    id: metric.Key?.Metric ?? DB_LOAD_METRIC,
    label: 'DB load',
    points: (metric.DataPoints ?? []).flatMap((point) =>
      point.Timestamp && point.Value !== undefined
        ? [{ timestamp: point.Timestamp.toISOString(), value: point.Value }]
        : [],
    ),
  }));
}

/** The top SQL statements or wait events by load, for the dashboard's tables. */
export async function getTopDimensions(
  context: RdsContext,
  resourceId: string,
  group: (typeof TOP_DIMENSION_GROUPS)[number],
  window: InsightsWindow,
): Promise<DimensionKeyDto[]> {
  const result = await context.pi().send(
    new DescribeDimensionKeysCommand({
      ServiceType: SERVICE_TYPE,
      Identifier: resourceId,
      StartTime: window.startTime,
      EndTime: window.endTime,
      Metric: DB_LOAD_METRIC,
      GroupBy: { Group: group, Limit: TOP_KEYS_LIMIT },
    }),
  );
  return (result.Keys ?? []).map((key) => ({
    dimensions: key.Dimensions ?? {},
    total: key.Total ?? 0,
  }));
}
