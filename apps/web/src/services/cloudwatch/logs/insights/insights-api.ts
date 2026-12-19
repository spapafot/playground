import { request } from '../../../../api/client';
import type { QueryResult, QuerySummary, StartQueryInput } from './insights-types';

const QUERIES_PATH = '/cloudwatch/logs/queries';

export const insightsApi = {
  /** Answers the new query's ID; its results come from getQueryResults once it runs. */
  startQuery: async (input: StartQueryInput): Promise<string> => {
    const body = await request<{ queryId: string }>(QUERIES_PATH, { method: 'POST', body: input });
    return body.queryId;
  },

  getQueryResults: async (queryId: string): Promise<QueryResult> => {
    const body = await request<{ query: QueryResult }>(
      `${QUERIES_PATH}/${encodeURIComponent(queryId)}`,
    );
    return body.query;
  },

  stopQuery: (queryId: string): Promise<void> =>
    request<void>(`${QUERIES_PATH}/${encodeURIComponent(queryId)}/stop`, { method: 'POST' }),

  listQueries: async (): Promise<QuerySummary[]> => {
    const body = await request<{ queries: QuerySummary[] }>(QUERIES_PATH);
    return body.queries;
  },
};
