import { request } from '../../../api/client';
import type { TagMap } from '../s3-types';
import { toEncryptionInput, type EncryptionChoice } from '../shared/EncryptionFields';
import type {
  CompactionInput,
  CreateTableBucketInput,
  CreateTableInput,
  FileRemovalInput,
  NamespaceSummary,
  SnapshotInput,
  TableBucketDetail,
  TableBucketSummary,
  TableDetail,
  TableId,
  TableStorageClass,
  TableSummary,
} from './table-buckets-types';

const API_PATH = '/s3/table-buckets';

function bucketPath(bucketName: string): string {
  return `${API_PATH}/${encodeURIComponent(bucketName)}`;
}

function tablePath({ bucketName, namespace, name }: TableId): string {
  return `${bucketPath(bucketName)}/tables/${encodeURIComponent(namespace)}/${encodeURIComponent(name)}`;
}

function put(path: string, body: unknown): Promise<void> {
  return request<void>(path, { method: 'PUT', body });
}

function remove(path: string): Promise<void> {
  return request<void>(path, { method: 'DELETE' });
}

export const tableBucketsApi = {
  listBuckets: async () => (await request<{ buckets: TableBucketSummary[] }>(API_PATH)).buckets,
  getBucket: async (name: string) =>
    (await request<{ bucket: TableBucketDetail }>(bucketPath(name))).bucket,
  createBucket: async ({ encryption, ...input }: CreateTableBucketInput) =>
    (
      await request<{ bucket: TableBucketDetail }>(API_PATH, {
        method: 'POST',
        body: { ...input, encryption: toEncryptionInput(encryption) },
      })
    ).bucket,
  deleteBucket: (name: string) => remove(bucketPath(name)),
  setEncryption: (name: string, encryption: EncryptionChoice) =>
    put(`${bucketPath(name)}/encryption`, toEncryptionInput(encryption)),
  setStorageClass: (name: string, storageClass: TableStorageClass) =>
    put(`${bucketPath(name)}/storage-class`, { storageClass }),
  setFileRemoval: (name: string, input: FileRemovalInput) =>
    put(`${bucketPath(name)}/file-removal`, input),
  putBucketPolicy: (name: string, policy: string) => put(`${bucketPath(name)}/policy`, { policy }),
  deleteBucketPolicy: (name: string) => remove(`${bucketPath(name)}/policy`),
  setBucketTags: (name: string, tags: TagMap) => put(`${bucketPath(name)}/tags`, { tags }),

  listNamespaces: async (bucketName: string) =>
    (await request<{ namespaces: NamespaceSummary[] }>(`${bucketPath(bucketName)}/namespaces`))
      .namespaces,
  createNamespace: (bucketName: string, name: string) =>
    request<{ namespace: { name: string } }>(`${bucketPath(bucketName)}/namespaces`, {
      method: 'POST',
      body: { name },
    }),
  deleteNamespace: (bucketName: string, name: string) =>
    remove(`${bucketPath(bucketName)}/namespaces/${encodeURIComponent(name)}`),

  listTables: async (bucketName: string) =>
    (await request<{ tables: TableSummary[] }>(`${bucketPath(bucketName)}/tables`)).tables,
  getTable: async (id: TableId) => (await request<{ table: TableDetail }>(tablePath(id))).table,
  createTable: async (bucketName: string, { encryption, ...input }: CreateTableInput) =>
    (
      await request<{ table: TableDetail }>(`${bucketPath(bucketName)}/tables`, {
        method: 'POST',
        body: { ...input, ...(encryption ? { encryption: toEncryptionInput(encryption) } : {}) },
      })
    ).table,
  deleteTable: (id: TableId) => remove(tablePath(id)),
  renameTable: (id: TableId, name: string) => put(`${tablePath(id)}/name`, { name }),
  setCompaction: (id: TableId, input: CompactionInput) => put(`${tablePath(id)}/compaction`, input),
  setSnapshots: (id: TableId, input: SnapshotInput) => put(`${tablePath(id)}/snapshots`, input),
  putTablePolicy: (id: TableId, policy: string) => put(`${tablePath(id)}/policy`, { policy }),
  deleteTablePolicy: (id: TableId) => remove(`${tablePath(id)}/policy`),
  setTableTags: (id: TableId, tags: TagMap) => put(`${tablePath(id)}/tags`, { tags }),
};
