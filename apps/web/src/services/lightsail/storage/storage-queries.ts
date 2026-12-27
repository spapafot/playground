import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import {
  metricTimeWindow,
  type MetricTimeRangeId,
  type MetricTimeWindow,
} from '../../../components/metric-time-range';
import type { MetricSeries } from '../../../components/MetricChart';
import { lightsailQueryKeys, pollWhile, useLightsailMutation } from '../lightsail-queries';
import type { DiskSummary } from '../lightsail-types';
import { storageApi } from './storage-api';
import type {
  BucketAccessKey,
  BucketDetail,
  BucketObjectListing,
  BucketSummary,
  CreateBucketInput,
  CreateDiskInput,
  CreatedBucketAccessKey,
  DiskSnapshotSummary,
  ResourceAccess,
  UpdateBucketInput,
} from './storage-types';

/**
 * Keys under lightsailQueryKeys.bucket(name), so any change to a bucket refreshes its access
 * keys, objects and metrics too. Disk snapshots sit under the shared snapshots key, which the
 * Snapshots page invalidates as well.
 */
export const storageQueryKeys = {
  accessKeys: (name: string) => [...lightsailQueryKeys.bucket(name), 'access-keys'] as const,
  objects: (name: string, prefix: string) =>
    [...lightsailQueryKeys.bucket(name), 'objects', prefix] as const,
  metrics: (name: string, range: MetricTimeRangeId) =>
    [...lightsailQueryKeys.bucket(name), 'metrics', range] as const,
  diskSnapshots: [...lightsailQueryKeys.snapshots, 'disk'] as const,
  diskSnapshot: (name: string) => [...lightsailQueryKeys.snapshots, 'disk', name] as const,
};

const TRANSITIONAL_DISK_STATES = new Set(['pending']);
const TRANSITIONAL_SNAPSHOT_STATES = new Set(['pending']);

export function isDiskTransitional(disk: DiskSummary): boolean {
  return TRANSITIONAL_DISK_STATES.has(disk.state);
}

export function useBuckets(): UseQueryResult<BucketSummary[], ApiError> {
  return useQuery<BucketSummary[], ApiError>({
    queryKey: lightsailQueryKeys.buckets,
    queryFn: storageApi.listBuckets,
  });
}

/** isEnabled false stops reading it, for example while it is being deleted. */
export function useBucket(name: string, isEnabled = true): UseQueryResult<BucketDetail, ApiError> {
  return useQuery<BucketDetail, ApiError>({
    queryKey: lightsailQueryKeys.bucket(name),
    queryFn: () => storageApi.getBucket(name),
    enabled: isEnabled,
  });
}

export function useBucketAccessKeys(name: string): UseQueryResult<BucketAccessKey[], ApiError> {
  return useQuery<BucketAccessKey[], ApiError>({
    queryKey: storageQueryKeys.accessKeys(name),
    queryFn: () => storageApi.listAccessKeys(name),
  });
}

export function useBucketObjects(
  name: string,
  prefix: string,
  isEnabled = true,
): UseQueryResult<BucketObjectListing, ApiError> {
  return useQuery<BucketObjectListing, ApiError>({
    queryKey: storageQueryKeys.objects(name, prefix),
    queryFn: () => storageApi.listObjects(name, prefix),
    enabled: isEnabled,
  });
}

export interface BucketMetricData {
  window: MetricTimeWindow;
  metrics: MetricSeries[];
}

export function useBucketMetrics(
  name: string,
  range: MetricTimeRangeId,
): UseQueryResult<BucketMetricData, ApiError> {
  return useQuery<BucketMetricData, ApiError>({
    queryKey: storageQueryKeys.metrics(name, range),
    queryFn: async () => {
      const answer = await storageApi.getMetrics(name, range);
      const fallback = metricTimeWindow(range);
      return {
        // The axis covers the window the API read, which ends when it answered
        window: {
          startTime: new Date(answer.startTime),
          endTime: new Date(answer.endTime),
          period: fallback.period,
        },
        metrics: answer.metrics,
      };
    },
  });
}

export function useCreateBucket(): UseMutationResult<BucketSummary, ApiError, CreateBucketInput> {
  return useLightsailMutation(storageApi.createBucket, [lightsailQueryKeys.buckets], {
    changesCount: true,
  });
}

export interface DeleteBucketVariables {
  name: string;
  forceDelete: boolean;
}

export function useDeleteBucket(): UseMutationResult<void, ApiError, DeleteBucketVariables> {
  return useLightsailMutation(
    ({ name, forceDelete }: DeleteBucketVariables) => storageApi.deleteBucket(name, forceDelete),
    [lightsailQueryKeys.buckets],
    { changesCount: true },
  );
}

export interface UpdateBucketVariables {
  name: string;
  changes: UpdateBucketInput;
}

export function useUpdateBucket(): UseMutationResult<void, ApiError, UpdateBucketVariables> {
  return useLightsailMutation(
    ({ name, changes }: UpdateBucketVariables) => storageApi.updateBucket(name, changes),
    [lightsailQueryKeys.buckets],
  );
}

export interface UpdateBucketBundleVariables {
  name: string;
  bundleId: string;
}

export function useUpdateBucketBundle(): UseMutationResult<
  void,
  ApiError,
  UpdateBucketBundleVariables
> {
  return useLightsailMutation(
    ({ name, bundleId }: UpdateBucketBundleVariables) =>
      storageApi.updateBucketBundle(name, bundleId),
    [lightsailQueryKeys.buckets],
  );
}

export function useCreateAccessKey(
  bucketName: string,
): UseMutationResult<CreatedBucketAccessKey, ApiError, void> {
  return useLightsailMutation(
    () => storageApi.createAccessKey(bucketName),
    [storageQueryKeys.accessKeys(bucketName)],
  );
}

export function useDeleteAccessKey(bucketName: string): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(
    (accessKeyId: string) => storageApi.deleteAccessKey(bucketName, accessKeyId),
    [storageQueryKeys.accessKeys(bucketName)],
  );
}

export interface ResourceAccessVariables {
  resourceName: string;
  access: ResourceAccess;
}

export function useSetResourceAccess(
  bucketName: string,
): UseMutationResult<void, ApiError, ResourceAccessVariables> {
  return useLightsailMutation(
    ({ resourceName, access }: ResourceAccessVariables) =>
      storageApi.setResourceAccess(bucketName, resourceName, access),
    [lightsailQueryKeys.bucket(bucketName)],
  );
}

export interface UploadObjectsVariables {
  prefix: string;
  files: readonly File[];
}

/** Uploads one file after the other into the folder; refreshes the listing and the metrics. */
export function useUploadObjects(
  bucketName: string,
): UseMutationResult<number, ApiError, UploadObjectsVariables> {
  return useLightsailMutation(
    async ({ prefix, files }: UploadObjectsVariables) => {
      for (const file of files) {
        await storageApi.uploadObject(bucketName, `${prefix}${file.name}`, file);
      }
      return files.length;
    },
    [lightsailQueryKeys.bucket(bucketName)],
  );
}

export interface CreateFolderVariables {
  prefix: string;
  folderName: string;
}

export function useCreateFolder(
  bucketName: string,
): UseMutationResult<void, ApiError, CreateFolderVariables> {
  return useLightsailMutation(
    ({ prefix, folderName }: CreateFolderVariables) =>
      storageApi.createFolder(bucketName, prefix, folderName),
    [lightsailQueryKeys.bucket(bucketName)],
  );
}

export interface DeleteObjectsVariables {
  keys: string[];
  prefixes: string[];
}

export function useDeleteObjects(
  bucketName: string,
): UseMutationResult<number, ApiError, DeleteObjectsVariables> {
  return useLightsailMutation(
    ({ keys, prefixes }: DeleteObjectsVariables) =>
      storageApi.deleteObjects(bucketName, keys, prefixes),
    [lightsailQueryKeys.bucket(bucketName)],
  );
}

interface UseDiskOptions {
  isEnabled?: boolean;
  /** A detach answers before the disk lets go of the instance; poll until it has. */
  isAwaitingDetach?: boolean;
}

export function useDisk(
  name: string,
  { isEnabled = true, isAwaitingDetach = false }: UseDiskOptions = {},
): UseQueryResult<DiskSummary, ApiError> {
  return useQuery<DiskSummary, ApiError>({
    queryKey: lightsailQueryKeys.disk(name),
    queryFn: () => storageApi.getDisk(name),
    enabled: isEnabled,
    refetchInterval: pollWhile(
      (disk: DiskSummary) => isDiskTransitional(disk) || (isAwaitingDetach && disk.isAttached),
    ),
  });
}

export function useCreateDisk(): UseMutationResult<DiskSummary, ApiError, CreateDiskInput> {
  return useLightsailMutation(storageApi.createDisk, [lightsailQueryKeys.disks], {
    changesCount: true,
  });
}

export function useDeleteDisk(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(storageApi.deleteDisk, [lightsailQueryKeys.disks], {
    changesCount: true,
  });
}

export function useDiskSnapshots(): UseQueryResult<DiskSnapshotSummary[], ApiError> {
  return useQuery<DiskSnapshotSummary[], ApiError>({
    queryKey: storageQueryKeys.diskSnapshots,
    queryFn: storageApi.listDiskSnapshots,
    refetchInterval: pollWhile((snapshots: DiskSnapshotSummary[]) =>
      snapshots.some((snapshot) => TRANSITIONAL_SNAPSHOT_STATES.has(snapshot.state)),
    ),
  });
}

/** name null skips the query, for a create form that does not start from a snapshot. */
export function useDiskSnapshot(
  name: string | null,
): UseQueryResult<DiskSnapshotSummary, ApiError> {
  return useQuery<DiskSnapshotSummary, ApiError>({
    queryKey: storageQueryKeys.diskSnapshot(name ?? ''),
    queryFn: () => storageApi.getDiskSnapshot(name ?? ''),
    enabled: name !== null,
    refetchInterval: pollWhile((snapshot: DiskSnapshotSummary) =>
      TRANSITIONAL_SNAPSHOT_STATES.has(snapshot.state),
    ),
  });
}

export interface CreateDiskSnapshotVariables {
  diskName: string;
  snapshotName: string;
}

export function useCreateDiskSnapshot(): UseMutationResult<
  DiskSnapshotSummary,
  ApiError,
  CreateDiskSnapshotVariables
> {
  return useLightsailMutation(
    ({ diskName, snapshotName }: CreateDiskSnapshotVariables) =>
      storageApi.createDiskSnapshot(diskName, snapshotName),
    [lightsailQueryKeys.snapshots],
  );
}

export function useDeleteDiskSnapshot(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(storageApi.deleteDiskSnapshot, [lightsailQueryKeys.snapshots]);
}
