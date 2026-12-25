import { request } from '../../../../api/client';

const LOOKUP_TABLES_PATH = '/cloudwatch/logs/lookup-tables';

export interface LookupTableSummary {
  name: string;
  arn: string;
  description: string;
  /** The columns the header row names, in order. */
  fields: string[];
  recordCount: number;
  sizeBytes: number;
  lastUpdatedTime: string | null;
}

export interface LookupTable extends LookupTableSummary {
  /** The CSV content, header row first. */
  tableBody: string;
}

export interface LookupTableInput {
  description: string;
  tableBody: string;
}

function tablePath(name: string): string {
  return `${LOOKUP_TABLES_PATH}/${encodeURIComponent(name)}`;
}

export const lookupTablesApi = {
  list: async (): Promise<LookupTableSummary[]> => {
    const body = await request<{ lookupTables: LookupTableSummary[] }>(LOOKUP_TABLES_PATH);
    return body.lookupTables;
  },

  get: async (name: string): Promise<LookupTable> => {
    const body = await request<{ lookupTable: LookupTable }>(tablePath(name));
    return body.lookupTable;
  },

  create: async (name: string, input: LookupTableInput): Promise<LookupTable> => {
    const body = await request<{ lookupTable: LookupTable }>(LOOKUP_TABLES_PATH, {
      method: 'POST',
      body: { name, ...input },
    });
    return body.lookupTable;
  },

  /** Saves what changed since `loaded`. New CSV content replaces the whole content. */
  update: async (
    name: string,
    input: LookupTableInput,
    loaded?: LookupTableInput,
  ): Promise<LookupTable> => {
    const body = await request<{ lookupTable: LookupTable }>(tablePath(name), {
      method: 'PUT',
      body: { ...input, loaded },
    });
    return body.lookupTable;
  },

  remove: (name: string): Promise<void> => request<void>(tablePath(name), { method: 'DELETE' }),
};

/** The routes as the browser calls them, for tests. */
export const lookupTablesUrl = `/api${LOOKUP_TABLES_PATH}`;

export function lookupTableUrl(name: string): string {
  return `/api${tablePath(name)}`;
}
