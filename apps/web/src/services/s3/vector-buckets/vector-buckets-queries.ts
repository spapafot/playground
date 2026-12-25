import { useInfiniteQuery, useMutation, useQuery, type QueryKey } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { TagsChange } from '../s3-types';
import type { PolicyInput } from '../shared/PolicyForm';
import type { LoggingChange } from '../shared/ServerAccessLoggingSection';
import { useInvalidatingMutation } from '../shared/use-invalidating-mutation';
import { vectorBucketsApi } from './vector-buckets-api';
import type {
  CreateVectorIndexInput,
  PutVectorInput,
  QueryVectorsInput,
  TextSearchFieldInput,
  VectorBucketDetail,
  VectorBucketSummary,
  VectorDetail,
  VectorIndexDetail,
  VectorIndexId,
  VectorIndexSummary,
  VectorMatch,
  VectorPage,
  VectorSummary,
} from './vector-buckets-types';

const keys = {
  buckets: ['s3', 'vector-buckets', 'list'] as const,
  bucket: (name: string) => ['s3', 'vector-buckets', 'detail', name] as const,
  indexes: (bucketName: string) => ['s3', 'vector-buckets', 'indexes', bucketName] as const,
  index: ({ bucketName, indexName }: VectorIndexId) =>
    ['s3', 'vector-buckets', 'index', bucketName, indexName] as const,
  /** Covers the list of vectors and each opened vector. */
  vectors: ({ bucketName, indexName }: VectorIndexId) =>
    ['s3', 'vector-buckets', 'vectors', bucketName, indexName] as const,
};

export function useVectorBuckets() {
  return useQuery<VectorBucketSummary[], ApiError>({
    queryKey: keys.buckets,
    queryFn: vectorBucketsApi.listBuckets,
  });
}

export function useVectorBucket(name: string) {
  return useQuery<VectorBucketDetail, ApiError>({
    queryKey: keys.bucket(name),
    queryFn: () => vectorBucketsApi.getBucket(name),
  });
}

export function useCreateVectorBucket() {
  return useInvalidatingMutation(vectorBucketsApi.createBucket, [keys.buckets]);
}

export function useDeleteVectorBucket() {
  return useInvalidatingMutation(vectorBucketsApi.deleteBucket, [keys.buckets]);
}

export function usePutVectorBucketPolicy(name: string) {
  return useInvalidatingMutation(
    (input: PolicyInput) => vectorBucketsApi.putPolicy(name, input),
    [keys.bucket(name)],
  );
}

export function useDeleteVectorBucketPolicy(name: string) {
  return useInvalidatingMutation<void>(
    () => vectorBucketsApi.deletePolicy(name),
    [keys.bucket(name)],
  );
}

export function useSetVectorBucketTags(name: string) {
  return useInvalidatingMutation(
    (change: TagsChange) => vectorBucketsApi.setBucketTags(name, change),
    [keys.bucket(name)],
  );
}

export function usePutVectorBucketLogging(name: string) {
  return useInvalidatingMutation(
    (change: LoggingChange) => vectorBucketsApi.putLogging(name, change),
    [keys.bucket(name)],
  );
}

export function useVectorIndexes(bucketName: string) {
  return useQuery<VectorIndexSummary[], ApiError>({
    queryKey: keys.indexes(bucketName),
    queryFn: () => vectorBucketsApi.listIndexes(bucketName),
  });
}

export function useVectorIndex(id: VectorIndexId) {
  return useQuery<VectorIndexDetail, ApiError>({
    queryKey: keys.index(id),
    queryFn: () => vectorBucketsApi.getIndex(id),
  });
}

export function useCreateVectorIndex(bucketName: string) {
  return useInvalidatingMutation(
    (input: CreateVectorIndexInput) => vectorBucketsApi.createIndex(bucketName, input),
    [keys.indexes(bucketName)],
  );
}

export function useDeleteVectorIndex(bucketName: string) {
  return useInvalidatingMutation(vectorBucketsApi.deleteIndex, [keys.indexes(bucketName)]);
}

export function useAddTextSearchField(id: VectorIndexId) {
  return useInvalidatingMutation(
    (field: TextSearchFieldInput) => vectorBucketsApi.addTextSearchField(id, field),
    [keys.index(id)],
  );
}

export function useRemoveTextSearchField(id: VectorIndexId) {
  return useInvalidatingMutation(
    (metadataKey: string) => vectorBucketsApi.removeTextSearchField(id, metadataKey),
    [keys.index(id)],
  );
}

export function useSetVectorIndexTags(id: VectorIndexId) {
  return useInvalidatingMutation(
    (change: TagsChange) => vectorBucketsApi.setIndexTags(id, change),
    [keys.index(id)],
  );
}

export function useVectors(id: VectorIndexId) {
  return useInfiniteQuery<VectorPage, ApiError, VectorSummary[], QueryKey, string | null>({
    queryKey: [...keys.vectors(id), 'list'],
    queryFn: ({ pageParam }) => vectorBucketsApi.listVectors(id, pageParam),
    initialPageParam: null,
    getNextPageParam: (page) => page.nextToken,
    select: ({ pages }) => pages.flatMap((page) => page.vectors),
  });
}

export function useVector(id: VectorIndexId, key: string) {
  return useQuery<VectorDetail, ApiError>({
    queryKey: [...keys.vectors(id), 'detail', key],
    queryFn: () => vectorBucketsApi.getVector(id, key),
  });
}

export function usePutVector(id: VectorIndexId) {
  return useInvalidatingMutation(
    (input: PutVectorInput) => vectorBucketsApi.putVector(id, input),
    [keys.vectors(id)],
  );
}

export function useDeleteVector(id: VectorIndexId) {
  return useInvalidatingMutation(
    (key: string) => vectorBucketsApi.deleteVector(id, key),
    [keys.vectors(id)],
  );
}

/** A mutation, because a query runs only when the user asks for it. */
export function useQueryVectors(id: VectorIndexId) {
  return useMutation<VectorMatch[], ApiError, QueryVectorsInput>({
    mutationFn: (input) => vectorBucketsApi.queryVectors(id, input),
  });
}
