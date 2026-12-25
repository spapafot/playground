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

/** A saved query as a tab opened or saved it. The tab's changes are the difference from it. */
export interface OpenedSavedQuery extends SaveQueryInput {
  id: string;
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

  /** Saves what changed since `loaded`, the query as it was opened. */
  update: (id: string, input: SaveQueryInput, loaded: SaveQueryInput): Promise<void> =>
    request<void>(`${SAVED_QUERIES_PATH}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: { ...input, loaded },
    }),

  remove: (id: string): Promise<void> =>
    request<void>(`${SAVED_QUERIES_PATH}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export const savedQueriesUrl = `/api${SAVED_QUERIES_PATH}`;

export function savedQueryUrl(id: string): string {
  return `${savedQueriesUrl}/${encodeURIComponent(id)}`;
}
