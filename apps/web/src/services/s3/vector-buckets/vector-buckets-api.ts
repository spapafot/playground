import { request } from '../../../api/client';
import type { TagsChange } from '../s3-types';
import type { PolicyInput } from '../shared/PolicyForm';
import { toEncryptionInput } from '../shared/EncryptionFields';
import type { LoggingChange } from '../shared/ServerAccessLoggingSection';
import type {
  CreateVectorBucketInput,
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
} from './vector-buckets-types';

const API_PATH = '/s3/vector-buckets';

function bucketPath(bucketName: string): string {
  return `${API_PATH}/${encodeURIComponent(bucketName)}`;
}

function indexPath({ bucketName, indexName }: VectorIndexId): string {
  return `${bucketPath(bucketName)}/indexes/${encodeURIComponent(indexName)}`;
}

export const vectorBucketsApi = {
  listBuckets: async () => (await request<{ buckets: VectorBucketSummary[] }>(API_PATH)).buckets,
  getBucket: async (name: string) =>
    (await request<{ bucket: VectorBucketDetail }>(bucketPath(name))).bucket,
  createBucket: async ({ encryption, ...input }: CreateVectorBucketInput) =>
    (
      await request<{ bucket: VectorBucketDetail }>(API_PATH, {
        method: 'POST',
        body: { ...input, encryption: toEncryptionInput(encryption) },
      })
    ).bucket,
  deleteBucket: (name: string) => request<void>(bucketPath(name), { method: 'DELETE' }),
  putPolicy: (name: string, input: PolicyInput) =>
    request<void>(`${bucketPath(name)}/policy`, { method: 'PUT', body: input }),
  deletePolicy: (name: string) => request<void>(`${bucketPath(name)}/policy`, { method: 'DELETE' }),
  setBucketTags: (name: string, change: TagsChange) =>
    request<void>(`${bucketPath(name)}/tags`, { method: 'PUT', body: change }),
  putLogging: (name: string, change: LoggingChange) =>
    request<void>(`${bucketPath(name)}/logging`, { method: 'PUT', body: change }),

  listIndexes: async (bucketName: string) =>
    (await request<{ indexes: VectorIndexSummary[] }>(`${bucketPath(bucketName)}/indexes`)).indexes,
  getIndex: async (id: VectorIndexId) =>
    (await request<{ index: VectorIndexDetail }>(indexPath(id))).index,
  createIndex: async (bucketName: string, { encryption, ...input }: CreateVectorIndexInput) =>
    (
      await request<{ index: VectorIndexDetail }>(`${bucketPath(bucketName)}/indexes`, {
        method: 'POST',
        body: { ...input, ...(encryption ? { encryption: toEncryptionInput(encryption) } : {}) },
      })
    ).index,
  deleteIndex: (id: VectorIndexId) => request<void>(indexPath(id), { method: 'DELETE' }),
  setIndexTags: (id: VectorIndexId, change: TagsChange) =>
    request<void>(`${indexPath(id)}/tags`, { method: 'PUT', body: change }),
  addTextSearchField: (id: VectorIndexId, { metadataKey, language }: TextSearchFieldInput) =>
    request<void>(`${indexPath(id)}/text-search-fields/${encodeURIComponent(metadataKey)}`, {
      method: 'PUT',
      body: { language },
    }),
  removeTextSearchField: (id: VectorIndexId, metadataKey: string) =>
    request<void>(`${indexPath(id)}/text-search-fields/${encodeURIComponent(metadataKey)}`, {
      method: 'DELETE',
    }),

  listVectors: (id: VectorIndexId, nextToken: string | null) =>
    request<VectorPage>(
      `${indexPath(id)}/vectors${nextToken ? `?nextToken=${encodeURIComponent(nextToken)}` : ''}`,
    ),
  getVector: async (id: VectorIndexId, key: string) =>
    (
      await request<{ vector: VectorDetail }>(
        `${indexPath(id)}/vector?key=${encodeURIComponent(key)}`,
      )
    ).vector,
  putVector: (id: VectorIndexId, input: PutVectorInput) =>
    request<void>(`${indexPath(id)}/vector`, { method: 'PUT', body: input }),
  deleteVector: (id: VectorIndexId, key: string) =>
    request<void>(`${indexPath(id)}/vectors`, { method: 'DELETE', body: { keys: [key] } }),
  queryVectors: async (id: VectorIndexId, input: QueryVectorsInput) =>
    (
      await request<{ matches: VectorMatch[] }>(`${indexPath(id)}/query`, {
        method: 'POST',
        body: input,
      })
    ).matches,
};
