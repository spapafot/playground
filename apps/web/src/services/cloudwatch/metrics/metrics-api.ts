import { request } from '../../../api/client';
import type { MetricSeries } from '../../../components/MetricChart';
import type { MetricDataRequest, MetricSummary } from './metrics-types';

export const metricsApi = {
  listMetrics: async (): Promise<MetricSummary[]> => {
    const body = await request<{ metrics: MetricSummary[] }>('/cloudwatch/metrics');
    return body.metrics;
  },

  getMetricData: async (input: MetricDataRequest): Promise<MetricSeries[]> => {
    const body = await request<{ results: MetricSeries[] }>('/cloudwatch/metric-data', {
      method: 'POST',
      body: input,
    });
    return body.results;
  },
};
