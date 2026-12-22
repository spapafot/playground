import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import {
  metricTimeWindow,
  type MetricTimeRangeId,
  type MetricTimeWindow,
} from '../../../components/metric-time-range';
import type { MetricSeries } from '../../../components/MetricChart';
import { clusterApiPath, serviceApiPath } from '../clusters/clusters-api';
import { clustersQueryKeys } from '../clusters/clusters-queries';

/** The cluster, or one of its services, whose graphs a tab shows. */
export interface MetricsResource {
  cluster: string;
  serviceName?: string;
}

/** The graphs' data and the window it covers, so the axis matches what was read. */
export interface EcsMetrics {
  window: MetricTimeWindow;
  metrics: MetricSeries[];
}

/** The window is computed when the query runs, so every refetch moves it up to now. */
export function useEcsMetrics(
  { cluster, serviceName }: MetricsResource,
  range: MetricTimeRangeId,
): UseQueryResult<EcsMetrics, ApiError> {
  return useQuery<EcsMetrics, ApiError>({
    queryKey: [...clustersQueryKeys.cluster(cluster), 'metrics', serviceName ?? null, range],
    queryFn: async () => {
      const window = metricTimeWindow(range);
      const query = new URLSearchParams({
        startTime: String(window.startTime.getTime()),
        endTime: String(window.endTime.getTime()),
        period: String(window.period),
      });
      const path = serviceName ? serviceApiPath(cluster, serviceName) : clusterApiPath(cluster);
      const body = await request<{ metrics: MetricSeries[] }>(
        `${path}/metrics?${query.toString()}`,
      );
      return { window, metrics: body.metrics };
    },
  });
}
