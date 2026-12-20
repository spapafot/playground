import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import type { MetricSeries } from '../../../components/MetricChart';
import {
  type MetricTimeRangeId,
  metricTimeWindow,
  type MetricTimeWindow,
} from '../../../components/metric-time-range';
import { httpApiApiPath } from '../apigateway-api';
import { apigatewayKeys } from '../apigateway-queries';

export interface StageMetrics {
  window: MetricTimeWindow;
  metrics: MetricSeries[];
}

/** Where a stage's metrics are read, and the query key they are cached under. */
export interface StageMetricsSource {
  path: string;
  queryKey: readonly unknown[];
}

export function httpStageMetricsSource(apiId: string, stageName: string): StageMetricsSource {
  return {
    path: `${httpApiApiPath(apiId)}/stages/${encodeURIComponent(stageName)}/metrics`,
    queryKey: [...apigatewayKeys.httpStages(apiId), stageName, 'metrics'],
  };
}

async function getStageMetrics(path: string, window: MetricTimeWindow): Promise<MetricSeries[]> {
  const query = new URLSearchParams({
    startTime: String(window.startTime.getTime()),
    endTime: String(window.endTime.getTime()),
    period: String(window.period),
  });
  return (await request<{ metrics: MetricSeries[] }>(`${path}?${query.toString()}`)).metrics;
}

/** The stage's AWS/ApiGateway metrics over a range that ends when the query runs. */
export function useStageMetrics(
  source: StageMetricsSource,
  range: MetricTimeRangeId,
): UseQueryResult<StageMetrics, ApiError> {
  return useQuery<StageMetrics, ApiError>({
    queryKey: [...source.queryKey, range],
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, metrics: await getStageMetrics(source.path, window) };
    },
  });
}
