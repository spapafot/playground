import { request } from '../../api/client';
import type {
  CreateTableInput,
  Item,
  ItemPage,
  PutItemMode,
  QueryInput,
  ScanInput,
  TableDetail,
  TableSummary,
  UpdateTableInput,
  UpdateTtlInput,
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

  /** Replaces the whole tag set; an empty object removes every tag. */
  setTags: (tableName: string, tags: Record<string, string>): Promise<void> =>
    request<void>(`${tablePath(tableName)}/tags`, { method: 'PUT', body: { tags } }),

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
  putItem: (tableName: string, item: Item, mode: PutItemMode): Promise<void> =>
    request<void>(`${tablePath(tableName)}/items`, { method: 'PUT', body: { item, mode } }),

  deleteItems: async (tableName: string, keys: Item[]): Promise<number> => {
    const body = await request<{ deleted: number }>(`${tablePath(tableName)}/items/delete`, {
      method: 'POST',
      body: { keys },
    });
    return body.deleted;
  },
};
