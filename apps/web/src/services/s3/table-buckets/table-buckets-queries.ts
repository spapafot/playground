import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { TagsChange } from '../s3-types';
import type { EncryptionChange } from '../shared/EncryptionSection';
import type { PolicyInput } from '../shared/PolicyForm';
import { useInvalidatingMutation } from '../shared/use-invalidating-mutation';
import type { WithLoaded } from '../shared/use-loaded-value';
import { tableBucketsApi } from './table-buckets-api';
import type {
  CompactionInput,
  CompactionSettings,
  CreateTableInput,
  FileRemovalInput,
  FileRemovalSettings,
  NamespaceSummary,
  SnapshotInput,
  SnapshotSettings,
  TableBucketDetail,
  TableBucketSummary,
  TableDetail,
  TableId,
  TableStorageClass,
  TableSummary,
} from './table-buckets-types';

const keys = {
  buckets: ['s3', 'table-buckets', 'list'] as const,
  bucket: (name: string) => ['s3', 'table-buckets', 'detail', name] as const,
  namespaces: (bucketName: string) => ['s3', 'table-buckets', 'namespaces', bucketName] as const,
  tables: (bucketName: string) => ['s3', 'table-buckets', 'tables', bucketName] as const,
  table: ({ bucketName, namespace, name }: TableId) =>
    ['s3', 'table-buckets', 'table', bucketName, namespace, name] as const,
};

export function useTableBuckets() {
  return useQuery<TableBucketSummary[], ApiError>({
    queryKey: keys.buckets,
    queryFn: tableBucketsApi.listBuckets,
  });
}

export function useTableBucket(name: string) {
  return useQuery<TableBucketDetail, ApiError>({
    queryKey: keys.bucket(name),
    queryFn: () => tableBucketsApi.getBucket(name),
  });
}

export function useCreateTableBucket() {
  return useInvalidatingMutation(tableBucketsApi.createBucket, [keys.buckets]);
}

export function useDeleteTableBucket() {
  return useInvalidatingMutation(tableBucketsApi.deleteBucket, [keys.buckets]);
}

export function useSetTableBucketEncryption(name: string) {
  return useInvalidatingMutation(
    (encryption: EncryptionChange) => tableBucketsApi.setEncryption(name, encryption),
    [keys.bucket(name)],
  );
}

export function useSetTableBucketStorageClass(name: string) {
  return useInvalidatingMutation(
    (storageClass: TableStorageClass) => tableBucketsApi.setStorageClass(name, storageClass),
    [keys.bucket(name)],
  );
}

export function useSetFileRemoval(name: string) {
  return useInvalidatingMutation(
    (input: WithLoaded<FileRemovalInput, FileRemovalSettings>) =>
      tableBucketsApi.setFileRemoval(name, input),
    [keys.bucket(name)],
  );
}

export function usePutTableBucketPolicy(name: string) {
  return useInvalidatingMutation(
    (input: PolicyInput) => tableBucketsApi.putBucketPolicy(name, input),
    [keys.bucket(name)],
  );
}

export function useDeleteTableBucketPolicy(name: string) {
  return useInvalidatingMutation<void>(
    () => tableBucketsApi.deleteBucketPolicy(name),
    [keys.bucket(name)],
  );
}

export function useSetTableBucketTags(name: string) {
  return useInvalidatingMutation(
    (change: TagsChange) => tableBucketsApi.setBucketTags(name, change),
    [keys.bucket(name)],
  );
}

export function useNamespaces(bucketName: string) {
  return useQuery<NamespaceSummary[], ApiError>({
    queryKey: keys.namespaces(bucketName),
    queryFn: () => tableBucketsApi.listNamespaces(bucketName),
  });
}

export function useCreateNamespace(bucketName: string) {
  return useInvalidatingMutation(
    (name: string) => tableBucketsApi.createNamespace(bucketName, name),
    [keys.namespaces(bucketName)],
  );
}

export function useDeleteNamespace(bucketName: string) {
  return useInvalidatingMutation(
    (name: string) => tableBucketsApi.deleteNamespace(bucketName, name),
    [keys.namespaces(bucketName)],
  );
}

export function useTables(bucketName: string) {
  return useQuery<TableSummary[], ApiError>({
    queryKey: keys.tables(bucketName),
    queryFn: () => tableBucketsApi.listTables(bucketName),
  });
}

export function useTable(id: TableId) {
  return useQuery<TableDetail, ApiError>({
    queryKey: keys.table(id),
    queryFn: () => tableBucketsApi.getTable(id),
  });
}

export function useCreateTable(bucketName: string) {
  return useInvalidatingMutation(
    (input: CreateTableInput) => tableBucketsApi.createTable(bucketName, input),
    [keys.tables(bucketName)],
  );
}

export function useDeleteTable(bucketName: string) {
  return useInvalidatingMutation(tableBucketsApi.deleteTable, [keys.tables(bucketName)]);
}

export function useRenameTable(id: TableId) {
  return useInvalidatingMutation(
    (name: string) => tableBucketsApi.renameTable(id, name),
    [keys.tables(id.bucketName)],
  );
}

export function useSetCompaction(id: TableId) {
  return useInvalidatingMutation(
    (input: WithLoaded<CompactionInput, CompactionSettings>) =>
      tableBucketsApi.setCompaction(id, input),
    [keys.table(id)],
  );
}

export function useSetSnapshots(id: TableId) {
  return useInvalidatingMutation(
    (input: WithLoaded<SnapshotInput, SnapshotSettings>) => tableBucketsApi.setSnapshots(id, input),
    [keys.table(id)],
  );
}

export function usePutTablePolicy(id: TableId) {
  return useInvalidatingMutation(
    (input: PolicyInput) => tableBucketsApi.putTablePolicy(id, input),
    [keys.table(id)],
  );
}

export function useDeleteTablePolicy(id: TableId) {
  return useInvalidatingMutation<void>(
    () => tableBucketsApi.deleteTablePolicy(id),
    [keys.table(id)],
  );
}

export function useSetTableTags(id: TableId) {
  return useInvalidatingMutation(
    (change: TagsChange) => tableBucketsApi.setTableTags(id, change),
    [keys.table(id)],
  );
}
