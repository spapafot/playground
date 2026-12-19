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

async function getStageMetrics(
  apiId: string,
  stageName: string,
  window: MetricTimeWindow,
): Promise<MetricSeries[]> {
  const query = new URLSearchParams({
    startTime: String(window.startTime.getTime()),
    endTime: String(window.endTime.getTime()),
    period: String(window.period),
  });
  const path = `${httpApiApiPath(apiId)}/stages/${encodeURIComponent(stageName)}/metrics`;
  return (await request<{ metrics: MetricSeries[] }>(`${path}?${query.toString()}`)).metrics;
}

/** The stage's AWS/ApiGateway metrics over a range that ends when the query runs. */
export function useStageMetrics(
  apiId: string,
  stageName: string,
  range: MetricTimeRangeId,
): UseQueryResult<StageMetrics, ApiError> {
  return useQuery<StageMetrics, ApiError>({
    queryKey: [...apigatewayKeys.httpStages(apiId), stageName, 'metrics', range],
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, metrics: await getStageMetrics(apiId, stageName, window) };
    },
  });
}
