import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import type { Bucket } from '../../api/types';
import { type CreateFolderInput, s3Api } from './s3-api';
import type {
  BucketPermissions,
  BucketProperties,
  CreateBucketInput,
  DeleteResult,
  ObjectDetail,
  ObjectListing,
  ObjectListPage,
  ObjectRef,
  ObjectRestore,
  ObjectVersion,
  TagsChange,
  VersionListing,
} from './s3-types';

/** All keys start with the shared bucket list key, so invalidating that refreshes everything. */
export const s3QueryKeys = {
  bucket: (bucketName: string) => [...queryKeys.buckets, bucketName] as const,
  properties: (bucketName: string) => [...queryKeys.buckets, bucketName, 'properties'] as const,
  permissions: (bucketName: string) => [...queryKeys.buckets, bucketName, 'permissions'] as const,
  objects: (bucketName: string) => [...queryKeys.buckets, bucketName, 'objects'] as const,
  objectListing: (bucketName: string, prefix: string) =>
    [...queryKeys.buckets, bucketName, 'objects', 'listing', prefix] as const,
  firstObjectsPage: (bucketName: string) =>
    [...queryKeys.buckets, bucketName, 'objects', 'first-page'] as const,
  versionListing: (bucketName: string, prefix: string) =>
    [...queryKeys.buckets, bucketName, 'objects', 'versions', prefix] as const,
  object: (bucketName: string, { key, versionId }: ObjectRef) =>
    [...queryKeys.buckets, bucketName, 'objects', 'detail', key, versionId ?? null] as const,
  objectVersions: (bucketName: string, key: string) =>
    [...queryKeys.buckets, bucketName, 'objects', 'versions-of', key] as const,
};

export function useBucket(bucketName: string): UseQueryResult<Bucket, ApiError> {
  return useQuery<Bucket, ApiError>({
    queryKey: s3QueryKeys.bucket(bucketName),
    queryFn: () => s3Api.getBucket(bucketName),
  });
}

export function useBucketProperties(
  bucketName: string,
): UseQueryResult<BucketProperties, ApiError> {
  return useQuery<BucketProperties, ApiError>({
    queryKey: s3QueryKeys.properties(bucketName),
    queryFn: () => s3Api.getBucketProperties(bucketName),
  });
}

export function useBucketPermissions(
  bucketName: string,
  isEnabled = true,
): UseQueryResult<BucketPermissions, ApiError> {
  return useQuery<BucketPermissions, ApiError>({
    queryKey: s3QueryKeys.permissions(bucketName),
    queryFn: () => s3Api.getBucketPermissions(bucketName),
    enabled: isEnabled,
  });
}

/** A restore takes seconds, and Download and Open wait for it. */
const RESTORE_POLL_MS = 2_000;

function pollWhileRestoring(
  objects: readonly { restore: ObjectRestore | null }[] | undefined,
): number | false {
  return objects?.some(({ restore }) => restore?.isOngoing) ? RESTORE_POLL_MS : false;
}

export function useObjectListing(
  bucketName: string,
  prefix: string,
  isEnabled = true,
): UseQueryResult<ObjectListing, ApiError> {
  return useQuery<ObjectListing, ApiError>({
    queryKey: s3QueryKeys.objectListing(bucketName, prefix),
    queryFn: () => s3Api.listAllObjects(bucketName, prefix),
    enabled: isEnabled,
    refetchInterval: ({ state }) => pollWhileRestoring(state.data?.objects),
  });
}

export function useVersionListing(
  bucketName: string,
  prefix: string,
  isEnabled: boolean,
): UseQueryResult<VersionListing, ApiError> {
  return useQuery<VersionListing, ApiError>({
    queryKey: s3QueryKeys.versionListing(bucketName, prefix),
    queryFn: () => s3Api.listAllVersions(bucketName, prefix),
    enabled: isEnabled,
    refetchInterval: ({ state }) => pollWhileRestoring(state.data?.versions),
  });
}

/** One page from the bucket root: enough to tell whether the bucket holds anything. */
export function useFirstObjectsPage(bucketName: string): UseQueryResult<ObjectListPage, ApiError> {
  return useQuery<ObjectListPage, ApiError>({
    queryKey: s3QueryKeys.firstObjectsPage(bucketName),
    queryFn: () => s3Api.listObjectsPage(bucketName, ''),
  });
}

export function useObject(
  bucketName: string,
  object: ObjectRef,
): UseQueryResult<ObjectDetail, ApiError> {
  return useQuery<ObjectDetail, ApiError>({
    queryKey: s3QueryKeys.object(bucketName, object),
    queryFn: () => s3Api.getObject(bucketName, object),
    refetchInterval: ({ state }) => pollWhileRestoring(state.data && [state.data]),
  });
}

export function useObjectVersions(
  bucketName: string,
  key: string,
): UseQueryResult<ObjectVersion[], ApiError> {
  return useQuery<ObjectVersion[], ApiError>({
    queryKey: s3QueryKeys.objectVersions(bucketName, key),
    queryFn: () => s3Api.getObjectVersions(bucketName, key),
    refetchInterval: ({ state }) => pollWhileRestoring(state.data),
  });
}

/** The bucket list and the dashboard counts both change when a bucket is added or removed. */
function useInvalidateBucketList(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      // Exact match only: refetching a deleted bucket's own queries would flash a "not found"
      // state on its page before the page navigates away.
      queryClient.invalidateQueries({ queryKey: queryKeys.buckets, exact: true }),
      queryClient.invalidateQueries({ queryKey: queryKeys.services }),
    ]);
  };
}

export function useInvalidateObjects(bucketName: string): () => Promise<void> {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: s3QueryKeys.objects(bucketName) });
}

export function useCreateBucket(): UseMutationResult<
  { name: string },
  ApiError,
  CreateBucketInput
> {
  const invalidateBucketList = useInvalidateBucketList();
  return useMutation<{ name: string }, ApiError, CreateBucketInput>({
    mutationFn: s3Api.createBucket,
    onSuccess: invalidateBucketList,
  });
}

export function useDeleteBucket(): UseMutationResult<void, ApiError, string> {
  const invalidateBucketList = useInvalidateBucketList();
  return useMutation<void, ApiError, string>({
    mutationFn: s3Api.deleteBucket,
    onSuccess: invalidateBucketList,
  });
}

export function useEmptyBucket(): UseMutationResult<DeleteResult, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<DeleteResult, ApiError, string>({
    mutationFn: s3Api.emptyBucket,
    onSuccess: (_result, bucketName) =>
      queryClient.invalidateQueries({ queryKey: s3QueryKeys.objects(bucketName) }),
  });
}

export function usePutBucketVersioning(
  bucketName: string,
): UseMutationResult<void, ApiError, boolean> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, boolean>({
    mutationFn: (enabled) => s3Api.putBucketVersioning(bucketName, enabled),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: s3QueryKeys.properties(bucketName) }),
  });
}

export function usePutBucketTags(
  bucketName: string,
): UseMutationResult<void, ApiError, TagsChange> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, TagsChange>({
    mutationFn: (change) => s3Api.putBucketTags(bucketName, change),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: s3QueryKeys.properties(bucketName) }),
  });
}

export function useCreateFolder(
  bucketName: string,
): UseMutationResult<{ key: string }, ApiError, CreateFolderInput> {
  const invalidateObjects = useInvalidateObjects(bucketName);
  return useMutation<{ key: string }, ApiError, CreateFolderInput>({
    mutationFn: (input) => s3Api.createFolder(bucketName, input),
    onSuccess: invalidateObjects,
  });
}
