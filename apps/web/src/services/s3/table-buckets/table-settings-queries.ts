import { useQuery } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import type { ServerAccessLogging } from '../shared/server-access-logging';
import type { LoggingChange } from '../shared/ServerAccessLoggingSection';
import { useInvalidatingMutation } from '../shared/use-invalidating-mutation';
import type {
  ReplicationConfiguration,
  ReplicationChange,
  TableId,
  TableReplication,
} from './table-buckets-types';

const API_PATH = '/s3/table-buckets';

function bucketPath(bucketName: string): string {
  return `${API_PATH}/${encodeURIComponent(bucketName)}`;
}

function tablePath({ bucketName, namespace, name }: TableId): string {
  return `${bucketPath(bucketName)}/tables/${encodeURIComponent(namespace)}/${encodeURIComponent(name)}`;
}

const keys = {
  logging: (name: string) => ['s3', 'table-buckets', 'logging', name] as const,
  requestMetrics: (name: string) => ['s3', 'table-buckets', 'request-metrics', name] as const,
  bucketReplication: (name: string) => ['s3', 'table-buckets', 'replication', name] as const,
  tableReplication: ({ bucketName, namespace, name }: TableId) =>
    ['s3', 'table-buckets', 'table-replication', bucketName, namespace, name] as const,
};

export function useTableBucketLogging(name: string) {
  return useQuery<ServerAccessLogging | null, ApiError>({
    queryKey: keys.logging(name),
    queryFn: async () =>
      (await request<{ logging: ServerAccessLogging | null }>(`${bucketPath(name)}/logging`))
        .logging,
  });
}

export function usePutTableBucketLogging(name: string) {
  return useInvalidatingMutation(
    (change: LoggingChange) =>
      request<void>(`${bucketPath(name)}/logging`, { method: 'PUT', body: change }),
    [keys.logging(name)],
  );
}

export function useRequestMetrics(name: string) {
  return useQuery<boolean, ApiError>({
    queryKey: keys.requestMetrics(name),
    queryFn: async () =>
      (await request<{ isEnabled: boolean }>(`${bucketPath(name)}/request-metrics`)).isEnabled,
  });
}

export function useSetRequestMetrics(name: string) {
  return useInvalidatingMutation(
    (isEnabled: boolean) =>
      request<void>(`${bucketPath(name)}/request-metrics`, {
        method: 'PUT',
        body: { isEnabled },
      }),
    [keys.requestMetrics(name)],
  );
}

export function useTableBucketReplication(name: string) {
  return useQuery<ReplicationConfiguration | null, ApiError>({
    queryKey: keys.bucketReplication(name),
    queryFn: async () =>
      (
        await request<{ replication: ReplicationConfiguration | null }>(
          `${bucketPath(name)}/replication`,
        )
      ).replication,
  });
}

export function usePutTableBucketReplication(name: string) {
  return useInvalidatingMutation(
    (input: ReplicationChange) =>
      request<void>(`${bucketPath(name)}/replication`, { method: 'PUT', body: input }),
    [keys.bucketReplication(name)],
  );
}

export function useDeleteTableBucketReplication(name: string) {
  return useInvalidatingMutation<void>(
    () => request<void>(`${bucketPath(name)}/replication`, { method: 'DELETE' }),
    [keys.bucketReplication(name)],
  );
}

export function useTableReplication(id: TableId) {
  return useQuery<TableReplication, ApiError>({
    queryKey: keys.tableReplication(id),
    queryFn: async () =>
      (await request<{ replication: TableReplication }>(`${tablePath(id)}/replication`))
        .replication,
  });
}

export function usePutTableReplication(id: TableId) {
  return useInvalidatingMutation(
    (input: ReplicationChange) =>
      request<void>(`${tablePath(id)}/replication`, { method: 'PUT', body: input }),
    [keys.tableReplication(id)],
  );
}

export function useDeleteTableReplication(id: TableId) {
  return useInvalidatingMutation<void>(
    () => request<void>(`${tablePath(id)}/replication`, { method: 'DELETE' }),
    [keys.tableReplication(id)],
  );
}
