import { TAB_PARAM } from '../s3-paths';
import type { VectorIndexId } from './vector-buckets-types';

const VECTOR_BUCKETS_PATH = '/s3/vector-buckets';

function bucketPath(bucketName: string): string {
  return `${VECTOR_BUCKETS_PATH}/${encodeURIComponent(bucketName)}`;
}

export const vectorBucketPaths = {
  list: VECTOR_BUCKETS_PATH,
  create: `${VECTOR_BUCKETS_PATH}/create`,
  bucketPattern: `${VECTOR_BUCKETS_PATH}/:bucket`,
  editPolicyPattern: `${VECTOR_BUCKETS_PATH}/:bucket/policy/edit`,
  createIndexPattern: `${VECTOR_BUCKETS_PATH}/:bucket/create-index`,
  indexPattern: `${VECTOR_BUCKETS_PATH}/:bucket/indexes/:index`,

  bucket: bucketPath,
  bucketTab: (bucketName: string, tabId: string) =>
    `${bucketPath(bucketName)}?${TAB_PARAM}=${tabId}`,
  editPolicy: (bucketName: string) => `${bucketPath(bucketName)}/policy/edit`,
  createIndex: (bucketName: string) => `${bucketPath(bucketName)}/create-index`,
  index: ({ bucketName, indexName }: VectorIndexId) =>
    `${bucketPath(bucketName)}/indexes/${encodeURIComponent(indexName)}`,
};
