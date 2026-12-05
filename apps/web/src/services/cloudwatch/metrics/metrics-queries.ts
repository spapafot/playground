import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import { metricsApi } from './metrics-api';
import { metricLabels } from './metrics-model';
import type { GraphedMetric, MetricDataResult, MetricSummary } from './metrics-types';

export const metricsQueryKeys = {
  metrics: ['cloudwatch', 'metrics'] as const,
  metricData: (range: MetricTimeRangeId, metrics: readonly GraphedMetric[]) =>
    ['cloudwatch', 'metric-data', range, metrics] as const,
};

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
  range: MetricTimeRangeId,
  metrics: readonly GraphedMetric[],
): UseQueryResult<MetricDataResult, ApiError> {
  return useQuery<MetricDataResult, ApiError>({
    queryKey: metricsQueryKeys.metricData(range, metrics),
    queryFn: async () => {
      const { startTime, endTime } = metricTimeWindow(range);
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
