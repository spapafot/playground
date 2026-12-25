import { request } from '../../../../api/client';
import type {
  LoadedMetricQuery,
  MetricQueryDefinition,
  MetricQueryInput,
  MetricQuerySummary,
} from './metric-queries-types';

const BASE_PATH = '/cloudwatch/metric-queries';

function queryPath(id: string): string {
  return `${BASE_PATH}/${encodeURIComponent(id)}`;
}

export const metricQueriesApi = {
  listQueries: async (): Promise<MetricQuerySummary[]> =>
    (await request<{ queries: MetricQuerySummary[] }>(BASE_PATH)).queries,

  getQuery: async (id: string): Promise<MetricQueryDefinition> =>
    (await request<{ query: MetricQueryDefinition }>(queryPath(id))).query,

  createQuery: async (input: MetricQueryInput): Promise<MetricQueryDefinition> =>
    (await request<{ query: MetricQueryDefinition }>(BASE_PATH, { method: 'POST', body: input }))
      .query,

  /** Saves what changed since `loaded`. */
  updateQuery: async (
    id: string,
    input: MetricQueryInput,
    loaded: LoadedMetricQuery,
  ): Promise<MetricQueryDefinition> =>
    (
      await request<{ query: MetricQueryDefinition }>(queryPath(id), {
        method: 'PUT',
        body: { ...input, loaded },
      })
    ).query,

  deleteQuery: async (id: string): Promise<void> => {
    await request<void>(queryPath(id), { method: 'DELETE' });
  },
};
