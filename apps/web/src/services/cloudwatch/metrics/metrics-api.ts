import { request } from '../../../api/client';
import type {
  GraphSeries,
  MetricDataRequest,
  MetricSummary,
  MetricUnitsRequest,
} from './metrics-types';

export const metricsApi = {
  listMetrics: async (): Promise<MetricSummary[]> => {
    const body = await request<{ metrics: MetricSummary[] }>('/cloudwatch/metrics');
    return body.metrics;
  },

  getMetricData: async (input: MetricDataRequest): Promise<GraphSeries[]> => {
    const body = await request<{ results: GraphSeries[] }>('/cloudwatch/metric-data', {
      method: 'POST',
      body: input,
    });
    return body.results;
  },

  /** Each metric's unit ("Milliseconds"), or null when it has no data in the window. */
  getMetricUnits: async (input: MetricUnitsRequest): Promise<(string | null)[]> => {
    const body = await request<{ units: (string | null)[] }>('/cloudwatch/metric-units', {
      method: 'POST',
      body: input,
    });
    return body.units;
  },
};
