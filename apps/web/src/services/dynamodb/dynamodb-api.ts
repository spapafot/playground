import { request } from '../../api/client';
import type {
  CreateTableInput,
  CreationTimePrecision,
  GlobalIndexInput,
  Item,
  ItemPage,
  KinesisDestination,
  PutItemInput,
  PutPolicyInput,
  QueryInput,
  ResourcePolicy,
  ScanInput,
  SetTagsInput,
  TableDetail,
  TableSummary,
  UpdateTableInput,
  UpdateTtlInput,
  VectorIndexInput,
  VectorSearchInput,
  VectorSearchResult,
} from './dynamodb-types';

const TABLES_PATH = '/dynamodb/tables';

function tablePath(tableName: string): string {
  return `${TABLES_PATH}/${encodeURIComponent(tableName)}`;
}

export const dynamodbApi = {
  listTables: async (): Promise<TableSummary[]> => {
    const body = await request<{ tables: TableSummary[] }>(TABLES_PATH);
    return body.tables;
  },

  getTable: async (tableName: string): Promise<TableDetail> => {
    const body = await request<{ table: TableDetail }>(tablePath(tableName));
    return body.table;
  },

  createTable: (input: CreateTableInput): Promise<{ name: string }> =>
    request<{ name: string }>(TABLES_PATH, { method: 'POST', body: input }),

  updateTable: (tableName: string, input: UpdateTableInput): Promise<void> =>
    request<void>(tablePath(tableName), { method: 'PATCH', body: input }),

  deleteTable: (tableName: string): Promise<void> =>
    request<void>(tablePath(tableName), { method: 'DELETE' }),

  updateTtl: (tableName: string, input: UpdateTtlInput): Promise<void> =>
    request<void>(`${tablePath(tableName)}/ttl`, { method: 'PUT', body: input }),

  /** Saves what changed between the loaded tags and the edited ones. */
  setTags: (tableName: string, input: SetTagsInput): Promise<void> =>
    request<void>(`${tablePath(tableName)}/tags`, { method: 'PUT', body: input }),

  /** Counts every item with a COUNT scan, unlike the periodic count in the table details. */
  countItems: async (tableName: string): Promise<number> => {
    const body = await request<{ count: number }>(`${tablePath(tableName)}/item-count`, {
      method: 'POST',
    });
    return body.count;
  },

  scan: (tableName: string, input: ScanInput, signal?: AbortSignal): Promise<ItemPage> =>
    request<ItemPage>(`${tablePath(tableName)}/scan`, { method: 'POST', body: input, signal }),

  query: (tableName: string, input: QueryInput, signal?: AbortSignal): Promise<ItemPage> =>
    request<ItemPage>(`${tablePath(tableName)}/query`, { method: 'POST', body: input, signal }),

  getItem: async (tableName: string, key: Item): Promise<Item> => {
    const body = await request<{ item: Item }>(`${tablePath(tableName)}/items/get`, {
      method: 'POST',
      body: { key },
    });
    return body.item;
  },

  /** "create" fails with 409 when the key exists; "replace" fails with 409 when it does not. */
  putItem: (tableName: string, input: PutItemInput): Promise<void> =>
    request<void>(`${tablePath(tableName)}/items`, { method: 'PUT', body: input }),

  deleteItems: async (tableName: string, keys: Item[]): Promise<number> => {
    const body = await request<{ deleted: number }>(`${tablePath(tableName)}/items/delete`, {
      method: 'POST',
      body: { keys },
    });
    return body.deleted;
  },

  vectorSearch: async (
    tableName: string,
    input: VectorSearchInput,
    signal?: AbortSignal,
  ): Promise<VectorSearchResult[]> => {
    const body = await request<{ results: VectorSearchResult[] }>(
      `${tablePath(tableName)}/vector-search`,
      { method: 'POST', body: input, signal },
    );
    return body.results;
  },

  getPolicy: (tableName: string): Promise<ResourcePolicy> =>
    request<ResourcePolicy>(`${tablePath(tableName)}/policy`),

  putPolicy: (tableName: string, input: PutPolicyInput): Promise<void> =>
    request<void>(`${tablePath(tableName)}/policy`, { method: 'PUT', body: input }),

  deletePolicy: (tableName: string): Promise<void> =>
    request<void>(`${tablePath(tableName)}/policy`, { method: 'DELETE' }),

  createGlobalIndex: (tableName: string, index: GlobalIndexInput): Promise<void> =>
    request<void>(`${tablePath(tableName)}/indexes`, { method: 'POST', body: index }),

  deleteGlobalIndex: (tableName: string, indexName: string): Promise<void> =>
    request<void>(`${tablePath(tableName)}/indexes/${encodeURIComponent(indexName)}`, {
      method: 'DELETE',
    }),

  createVectorIndex: (tableName: string, index: VectorIndexInput): Promise<void> =>
    request<void>(`${tablePath(tableName)}/vector-indexes`, { method: 'POST', body: index }),

  deleteVectorIndex: (tableName: string, indexName: string): Promise<void> =>
    request<void>(`${tablePath(tableName)}/vector-indexes/${encodeURIComponent(indexName)}`, {
      method: 'DELETE',
    }),

  updatePointInTimeRecovery: (
    tableName: string,
    input: { enabled: boolean; recoveryPeriodInDays?: number },
  ): Promise<void> => request<void>(`${tablePath(tableName)}/pitr`, { method: 'PUT', body: input }),

  listKinesisDestinations: async (tableName: string): Promise<KinesisDestination[]> => {
    const body = await request<{ destinations: KinesisDestination[] }>(
      `${tablePath(tableName)}/kinesis-destinations`,
    );
    return body.destinations;
  },

  enableKinesisDestination: (
    tableName: string,
    streamArn: string,
    precision: CreationTimePrecision,
  ): Promise<void> =>
    request<void>(`${tablePath(tableName)}/kinesis-destinations`, {
      method: 'POST',
      body: { streamArn, precision },
    }),

  updateKinesisDestination: (
    tableName: string,
    streamArn: string,
    precision: CreationTimePrecision,
  ): Promise<void> =>
    request<void>(`${tablePath(tableName)}/kinesis-destinations`, {
      method: 'PATCH',
      body: { streamArn, precision },
    }),

  disableKinesisDestination: (tableName: string, streamArn: string): Promise<void> =>
    request<void>(`${tablePath(tableName)}/kinesis-destinations/disable`, {
      method: 'POST',
      body: { streamArn },
    }),
};
