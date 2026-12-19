import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { graphTimeWindow, type GraphTimeRange } from '../time-range/graph-time-range';
import { metricsApi } from './metrics-api';
import { metricLabels } from './metrics-model';
import type {
  GraphedMetric,
  MetricDataQuery,
  MetricDataResult,
  MetricSummary,
} from './metrics-types';

export const metricsQueryKeys = {
  metrics: ['cloudwatch', 'metrics'] as const,
  metricData: (range: GraphTimeRange, metrics: readonly GraphedMetric[]) =>
    ['cloudwatch', 'metric-data', range, metrics] as const,
  metricQueries: (range: GraphTimeRange, queries: readonly MetricDataQuery[]) =>
    ['cloudwatch', 'metric-data', 'queries', range, queries] as const,
  metricUnits: (range: GraphTimeRange, metrics: readonly MetricSummary[]) =>
    ['cloudwatch', 'metric-units', range, metrics] as const,
};

/** GetMetricStatistics is asked once per metric, so a graph of more metrics shows no unit. */
const MAX_UNIT_METRICS = 100;

/**
 * The unit the metrics share ("Milliseconds"), or null when they have none or differ. Metrics
 * without data in the range don't count; ListMetrics and GetMetricData return no units.
 */
export function useSharedMetricUnit(
  range: GraphTimeRange,
  metrics: readonly MetricSummary[],
): string | null {
  const units = useQuery<(string | null)[], ApiError>({
    queryKey: metricsQueryKeys.metricUnits(range, metrics),
    queryFn: () => {
      const { startTime, endTime } = graphTimeWindow(range);
      return metricsApi.getMetricUnits({
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        metrics: metrics.map(({ namespace, metricName, dimensions }) => ({
          namespace,
          metricName,
          dimensions,
        })),
      });
    },
    enabled: metrics.length > 0 && metrics.length <= MAX_UNIT_METRICS,
    placeholderData: keepPreviousData,
  });
  if (metrics.length === 0) return null;
  const known = new Set((units.data ?? []).filter((unit): unit is string => unit !== null));
  return known.size === 1 ? ([...known][0] ?? null) : null;
}

export function useMetrics(): UseQueryResult<MetricSummary[], ApiError> {
  return useQuery<MetricSummary[], ApiError>({
    queryKey: metricsQueryKeys.metrics,
    queryFn: metricsApi.listMetrics,
  });
}

/**
 * The graphed metrics over a range that ends when the data is fetched, so a refetch (the
 * refresh button) moves the window to now. The window comes back with the series, for the
 * chart's time axis.
 */
export function useMetricData(
  range: GraphTimeRange,
  metrics: readonly GraphedMetric[],
): UseQueryResult<MetricDataResult, ApiError> {
  return useQuery<MetricDataResult, ApiError>({
    queryKey: metricsQueryKeys.metricData(range, metrics),
    queryFn: async () => {
      const { startTime, endTime } = graphTimeWindow(range);
      const labels = metricLabels(metrics);
      const series = await metricsApi.getMetricData({
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        queries: metrics.map((metric, index) => ({
          ...metric,
          id: `m${index}`,
          label: labels[index],
        })),
      });
      return { series, startTime, endTime };
    },
    enabled: metrics.length > 0,
    // The previous graph stays while a changed range or statistic loads
    placeholderData: keepPreviousData,
  });
}

/**
 * Any mix of metrics, math, SEARCH() and Metrics Insights queries over a range, as the Graphed
 * metrics tab and dashboard widgets send them. SEARCH and SQL queries can answer several series.
 */
export function useMetricQueries(
  range: GraphTimeRange,
  queries: readonly MetricDataQuery[],
): UseQueryResult<MetricDataResult, ApiError> {
  return useQuery<MetricDataResult, ApiError>({
    queryKey: metricsQueryKeys.metricQueries(range, queries),
    queryFn: async () => {
      const { startTime, endTime } = graphTimeWindow(range);
      const series = await metricsApi.getMetricData({
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        queries: [...queries],
      });
      return { series, startTime, endTime };
    },
    enabled: queries.some((query) => query.returnData ?? true),
    placeholderData: keepPreviousData,
  });
}
