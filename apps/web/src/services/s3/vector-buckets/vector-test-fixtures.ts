import type { VectorBucketDetail, VectorIndexDetail } from './vector-buckets-types';

export const BUCKET: VectorBucketDetail = {
  name: 'media',
  arn: 'arn:aws:s3vectors:us-east-1:000000000000:bucket/media',
  region: 'us-east-1',
  creationDate: '2026-12-01T10:00:00.000Z',
  defaultIndexMode: 'ENHANCED',
  logging: null,
  encryption: { type: 'AES256', kmsKeyId: null },
  policy: null,
  tags: {},
};
export const INDEX: VectorIndexDetail = {
  name: 'movies',
  bucketName: 'media',
  arn: `${BUCKET.arn}/index/movies`,
  creationDate: '2026-12-01T10:00:00.000Z',
  dataType: 'float32',
  dimension: 2,
  distanceMetric: 'cosine',
  indexMode: 'ENHANCED',
  nonFilterableMetadataKeys: ['plot'],
  textSearchFields: [],
  encryption: { type: 'AES256', kmsKeyId: null },
  tags: {},
};
export const LIST_PATH = '/api/s3/vector-buckets';
export const BUCKET_PATH = `${LIST_PATH}/media`;
export const INDEX_PATH = `${BUCKET_PATH}/indexes/movies`;
export const INDEX_PAGE = '/s3/vector-buckets/media/indexes/movies';
