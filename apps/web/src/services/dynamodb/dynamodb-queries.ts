import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { dynamodbApi } from './dynamodb-api';
import type {
  CreateTableInput,
  Item,
  ItemPage,
  PutItemMode,
  QueryInput,
  ScanInput,
  TableDetail,
  TableStatus,
  TableSummary,
  TtlStatus,
  UpdateTableInput,
  UpdateTtlInput,
} from './dynamodb-types';

/** Short enough to follow a table through CREATING and DELETING, which take seconds. */
export const TRANSITION_POLL_INTERVAL_MS = 2000;

const TRANSITIONAL_STATUSES = new Set<TableStatus>(['CREATING', 'UPDATING', 'DELETING']);
const TRANSITIONAL_TTL_STATUSES = new Set<TtlStatus>(['ENABLING', 'DISABLING']);

export const dynamodbKeys = {
  all: ['dynamodb'] as const,
  tables: ['dynamodb', 'tables'] as const,
  table: (tableName: string) => ['dynamodb', 'tables', tableName] as const,
  items: (tableName: string) => ['dynamodb', 'items', tableName] as const,
  itemPage: (tableName: string, operation: ItemOperation | null, pageToken: string | undefined) =>
    ['dynamodb', 'items', tableName, operation, pageToken ?? null] as const,
  itemsByKey: (tableName: string) => ['dynamodb', 'item', tableName] as const,
  item: (tableName: string, key: Item) => ['dynamodb', 'item', tableName, key] as const,
};

export function isTransitional(status: TableStatus): boolean {
  return TRANSITIONAL_STATUSES.has(status);
}

export function useTables(): UseQueryResult<TableSummary[], ApiError> {
  return useQuery<TableSummary[], ApiError>({
    queryKey: dynamodbKeys.tables,
    queryFn: dynamodbApi.listTables,
    refetchInterval: (query) =>
      query.state.data?.some((table) => isTransitional(table.status))
        ? TRANSITION_POLL_INTERVAL_MS
        : false,
  });
}

export function useTable(tableName: string): UseQueryResult<TableDetail, ApiError> {
  return useQuery<TableDetail, ApiError>({
    queryKey: dynamodbKeys.table(tableName),
    queryFn: () => dynamodbApi.getTable(tableName),
    enabled: tableName !== '',
    refetchInterval: (query) => {
      const table = query.state.data;
      if (!table) {
        return false;
      }
      const isIndexBusy = table.indexes.some(
        (index) => index.status !== null && index.status !== 'ACTIVE',
      );
      const isTtlBusy = TRANSITIONAL_TTL_STATUSES.has(table.ttl.status);
      return isTransitional(table.status) || isIndexBusy || isTtlBusy
        ? TRANSITION_POLL_INTERVAL_MS
        : false;
    },
  });
}

/** Table lists, table details and the dashboard count all change after a table mutation. */
function useInvalidateTables(): (tableName?: string) => Promise<void> {
  const queryClient = useQueryClient();
  return async (tableName) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: dynamodbKeys.tables, exact: true }),
      tableName
        ? queryClient.invalidateQueries({ queryKey: dynamodbKeys.table(tableName) })
        : Promise.resolve(),
      queryClient.invalidateQueries({ queryKey: queryKeys.services }),
    ]);
  };
}

export function useCreateTable(): UseMutationResult<{ name: string }, ApiError, CreateTableInput> {
  const invalidateTables = useInvalidateTables();
  return useMutation<{ name: string }, ApiError, CreateTableInput>({
    mutationFn: dynamodbApi.createTable,
    onSuccess: () => invalidateTables(),
  });
}

export function useUpdateTable(
  tableName: string,
): UseMutationResult<void, ApiError, UpdateTableInput> {
  const invalidateTables = useInvalidateTables();
  return useMutation<void, ApiError, UpdateTableInput>({
    mutationFn: (input) => dynamodbApi.updateTable(tableName, input),
    onSuccess: () => invalidateTables(tableName),
  });
}

export interface DeleteTablesResult {
  deleted: string[];
  failed: { tableName: string; error: ApiError }[];
}

/** Deletes each table on its own, so one failure does not hide the others' results. */
export function useDeleteTables(): UseMutationResult<DeleteTablesResult, ApiError, string[]> {
  const invalidateTables = useInvalidateTables();
  return useMutation<DeleteTablesResult, ApiError, string[]>({
    mutationFn: async (tableNames) => {
      const results = await Promise.allSettled(tableNames.map(dynamodbApi.deleteTable));
      const result: DeleteTablesResult = { deleted: [], failed: [] };
      results.forEach((outcome, index) => {
        const tableName = tableNames[index] ?? '';
        if (outcome.status === 'fulfilled') {
          result.deleted.push(tableName);
        } else {
          result.failed.push({ tableName, error: outcome.reason as ApiError });
        }
      });
      return result;
    },
    // Only the list: refetching a deleted table's own detail query would show a 404 on the
    // table page before it navigates away.
    onSuccess: () => invalidateTables(),
  });
}

export function useUpdateTtl(tableName: string): UseMutationResult<void, ApiError, UpdateTtlInput> {
  const invalidateTables = useInvalidateTables();
  return useMutation<void, ApiError, UpdateTtlInput>({
    mutationFn: (input) => dynamodbApi.updateTtl(tableName, input),
    onSuccess: () => invalidateTables(tableName),
  });
}

export function useSetTableTags(
  tableName: string,
): UseMutationResult<void, ApiError, Record<string, string>> {
  const invalidateTables = useInvalidateTables();
  return useMutation<void, ApiError, Record<string, string>>({
    mutationFn: (tags) => dynamodbApi.setTags(tableName, tags),
    onSuccess: () => invalidateTables(tableName),
  });
}

export function useCountItems(tableName: string): UseMutationResult<number, ApiError, void> {
  return useMutation<number, ApiError, void>({
    mutationFn: () => dynamodbApi.countItems(tableName),
  });
}

/** A scan or a query as Explore items runs it, without the page token. */
export type ItemOperation =
  | { kind: 'scan'; input: Omit<ScanInput, 'nextToken'> }
  | { kind: 'query'; input: Omit<QueryInput, 'nextToken'> };

/** One page of a scan or query; pass the nextToken of the previous page for the next one. */
export function useItemPage(
  tableName: string,
  operation: ItemOperation | null,
  pageToken: string | undefined,
): UseQueryResult<ItemPage, ApiError> {
  return useQuery<ItemPage, ApiError>({
    queryKey: dynamodbKeys.itemPage(tableName, operation, pageToken),
    queryFn: ({ signal }) => {
      if (!operation) {
        throw new Error('No operation to run.');
      }
      return operation.kind === 'scan'
        ? dynamodbApi.scan(tableName, { ...operation.input, nextToken: pageToken }, signal)
        : dynamodbApi.query(tableName, { ...operation.input, nextToken: pageToken }, signal);
    },
    enabled: operation !== null && tableName !== '',
    placeholderData: keepPreviousData,
  });
}

export function useItem(tableName: string, key: Item | null): UseQueryResult<Item, ApiError> {
  return useQuery<Item, ApiError>({
    queryKey: dynamodbKeys.item(tableName, key ?? {}),
    queryFn: () => dynamodbApi.getItem(tableName, key ?? {}),
    enabled: key !== null && tableName !== '',
  });
}

function useInvalidateItems(tableName: string): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: dynamodbKeys.items(tableName) }),
      queryClient.invalidateQueries({ queryKey: dynamodbKeys.itemsByKey(tableName) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.services }),
    ]);
  };
}

export function usePutItem(
  tableName: string,
): UseMutationResult<void, ApiError, { item: Item; mode: PutItemMode }> {
  const invalidateItems = useInvalidateItems(tableName);
  return useMutation<void, ApiError, { item: Item; mode: PutItemMode }>({
    mutationFn: ({ item, mode }) => dynamodbApi.putItem(tableName, item, mode),
    onSuccess: invalidateItems,
  });
}

export function useDeleteItems(tableName: string): UseMutationResult<number, ApiError, Item[]> {
  const invalidateItems = useInvalidateItems(tableName);
  return useMutation<number, ApiError, Item[]>({
    mutationFn: (keys) => dynamodbApi.deleteItems(tableName, keys),
    onSuccess: invalidateItems,
  });
}
