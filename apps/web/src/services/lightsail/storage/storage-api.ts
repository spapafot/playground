import { API_BASE_PATH, request } from '../../../api/client';
import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import { resourceApiPath } from '../lightsail-api';
import type { DiskSummary } from '../lightsail-types';
import type {
  BucketAccessKey,
  BucketMetrics,
  BucketObjectListing,
  BucketDetail,
  BucketSummary,
  CreateBucketInput,
  CreateDiskInput,
  CreatedBucketAccessKey,
  DiskSnapshotSummary,
  ResourceAccess,
  UpdateBucketInput,
} from './storage-types';

const bucketPath = (name: string): string => resourceApiPath('buckets', name);
const diskPath = (name: string): string => resourceApiPath('disks', name);
const snapshotPath = (name: string): string => resourceApiPath('disk-snapshots', name);

/** A plain URL for a link: the browser downloads the object without going through fetch. */
export function objectDownloadUrl(bucketName: string, key: string): string {
  return `${API_BASE_PATH}${bucketPath(bucketName)}/objects/download?key=${encodeURIComponent(key)}`;
}

export const storageApi = {
  listBuckets: async (): Promise<BucketSummary[]> =>
    (await request<{ buckets: BucketSummary[] }>('/lightsail/buckets')).buckets,

  getBucket: async (name: string): Promise<BucketDetail> =>
    (await request<{ bucket: BucketDetail }>(bucketPath(name))).bucket,

  createBucket: async (input: CreateBucketInput): Promise<BucketSummary> =>
    (
      await request<{ bucket: BucketSummary }>('/lightsail/buckets', {
        method: 'POST',
        body: input,
      })
    ).bucket,

  updateBucket: async (name: string, changes: UpdateBucketInput): Promise<void> => {
    await request<void>(bucketPath(name), { method: 'PATCH', body: changes });
  },

  updateBucketBundle: async (name: string, bundleId: string): Promise<void> => {
    await request<void>(`${bucketPath(name)}/bundle`, { method: 'PUT', body: { bundleId } });
  },

  /** forceDelete also deletes every object (and object version) in the bucket. */
  deleteBucket: async (name: string, forceDelete: boolean): Promise<void> => {
    const query = forceDelete ? '?forceDelete=true' : '';
    await request<void>(`${bucketPath(name)}${query}`, { method: 'DELETE' });
  },

  listAccessKeys: async (bucketName: string): Promise<BucketAccessKey[]> =>
    (await request<{ accessKeys: BucketAccessKey[] }>(`${bucketPath(bucketName)}/access-keys`))
      .accessKeys,

  createAccessKey: async (bucketName: string): Promise<CreatedBucketAccessKey> =>
    (
      await request<{ accessKey: CreatedBucketAccessKey }>(
        `${bucketPath(bucketName)}/access-keys`,
        { method: 'POST' },
      )
    ).accessKey,

  deleteAccessKey: async (bucketName: string, accessKeyId: string): Promise<void> => {
    await request<void>(
      `${bucketPath(bucketName)}/access-keys/${encodeURIComponent(accessKeyId)}`,
      { method: 'DELETE' },
    );
  },

  setResourceAccess: async (
    bucketName: string,
    resourceName: string,
    access: ResourceAccess,
  ): Promise<void> => {
    await request<void>(`${bucketPath(bucketName)}/resource-access`, {
      method: 'PUT',
      body: { resourceName, access },
    });
  },

  getMetrics: (bucketName: string, range: MetricTimeRangeId): Promise<BucketMetrics> =>
    request<BucketMetrics>(`${bucketPath(bucketName)}/metrics?range=${range}`),

  listObjects: (bucketName: string, prefix: string): Promise<BucketObjectListing> =>
    request<BucketObjectListing>(
      `${bucketPath(bucketName)}/objects?prefix=${encodeURIComponent(prefix)}`,
    ),

  uploadObject: async (bucketName: string, key: string, file: Blob): Promise<void> => {
    await request<{ key: string }>(
      `${bucketPath(bucketName)}/objects?key=${encodeURIComponent(key)}`,
      { method: 'PUT', rawBody: file, contentType: file.type },
    );
  },

  createFolder: async (bucketName: string, prefix: string, folderName: string): Promise<void> => {
    await request<{ key: string }>(`${bucketPath(bucketName)}/folders`, {
      method: 'POST',
      body: { prefix, folderName },
    });
  },

  /** Keys are objects; prefixes are folders, deleted with everything in them. */
  deleteObjects: async (bucketName: string, keys: string[], prefixes: string[]): Promise<number> =>
    (
      await request<{ deletedCount: number }>(`${bucketPath(bucketName)}/objects`, {
        method: 'DELETE',
        body: { keys, prefixes },
      })
    ).deletedCount,

  getDisk: async (name: string): Promise<DiskSummary> =>
    (await request<{ disk: DiskSummary }>(diskPath(name))).disk,

  createDisk: async (input: CreateDiskInput): Promise<DiskSummary> =>
    (await request<{ disk: DiskSummary }>('/lightsail/disks', { method: 'POST', body: input }))
      .disk,

  deleteDisk: async (name: string): Promise<void> => {
    // Without the flag, Lightsail refuses to delete a disk that has automatic snapshots on
    await request<void>(`${diskPath(name)}?forceDeleteAddOns=true`, { method: 'DELETE' });
  },

  listDiskSnapshots: async (): Promise<DiskSnapshotSummary[]> =>
    (await request<{ snapshots: DiskSnapshotSummary[] }>('/lightsail/disk-snapshots')).snapshots,

  getDiskSnapshot: async (name: string): Promise<DiskSnapshotSummary> =>
    (await request<{ snapshot: DiskSnapshotSummary }>(snapshotPath(name))).snapshot,

  createDiskSnapshot: async (
    diskName: string,
    snapshotName: string,
  ): Promise<DiskSnapshotSummary> =>
    (
      await request<{ snapshot: DiskSnapshotSummary }>(`${diskPath(diskName)}/snapshots`, {
        method: 'POST',
        body: { snapshotName },
      })
    ).snapshot,

  deleteDiskSnapshot: async (name: string): Promise<void> => {
    await request<void>(snapshotPath(name), { method: 'DELETE' });
  },
};
