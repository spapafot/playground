import { request } from '../../../../api/client';

const SAVED_QUERIES_PATH = '/cloudwatch/logs/query-definitions';

/** A saved query (query definition). A "/" in the name puts it in a folder. */
export interface SavedQuery {
  id: string;
  name: string;
  queryString: string;
  logGroupNames: string[];
  lastModified: string | null;
}

export interface SaveQueryInput {
  name: string;
  queryString: string;
  logGroupNames: string[];
}

export const savedQueriesApi = {
  list: async (): Promise<SavedQuery[]> => {
    const body = await request<{ queryDefinitions: SavedQuery[] }>(SAVED_QUERIES_PATH);
    return body.queryDefinitions;
  },

  create: async (input: SaveQueryInput): Promise<SavedQuery> => {
    const body = await request<{ queryDefinition: SavedQuery }>(SAVED_QUERIES_PATH, {
      method: 'POST',
      body: input,
    });
    return body.queryDefinition;
  },

  update: (id: string, input: SaveQueryInput): Promise<void> =>
    request<void>(`${SAVED_QUERIES_PATH}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: input,
    }),

  remove: (id: string): Promise<void> =>
    request<void>(`${SAVED_QUERIES_PATH}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export const savedQueriesUrl = `/api${SAVED_QUERIES_PATH}`;

export function savedQueryUrl(id: string): string {
  return `${savedQueriesUrl}/${encodeURIComponent(id)}`;
}
