import type { TagMap } from '../s3-types';
import type { EncryptionChoice } from '../shared/EncryptionFields';
import type { StoredEncryption } from '../shared/EncryptionSection';

export interface VectorBucketSummary {
  name: string;
  arn: string;
  region: string;
  creationDate: string | null;
}

export interface VectorBucketDetail extends VectorBucketSummary {
  encryption: StoredEncryption;
  policy: string | null;
  tags: TagMap;
}

export interface CreateVectorBucketInput {
  name: string;
  encryption: EncryptionChoice;
  tags?: TagMap;
}

export interface VectorIndexSummary {
  name: string;
  arn: string;
  creationDate: string | null;
}

export type DistanceMetric = 'cosine' | 'euclidean';

export interface VectorIndexDetail extends VectorIndexSummary {
  bucketName: string;
  dataType: string;
  dimension: number | null;
  distanceMetric: string;
  nonFilterableMetadataKeys: string[];
  encryption: StoredEncryption;
  tags: TagMap;
}

export interface VectorIndexId {
  bucketName: string;
  indexName: string;
}

export interface CreateVectorIndexInput {
  name: string;
  dimension: number;
  distanceMetric: DistanceMetric;
  nonFilterableMetadataKeys: string[];
  /** Left out to take the vector bucket's encryption. */
  encryption?: EncryptionChoice;
  tags?: TagMap;
}

export interface VectorSummary {
  key: string;
  /** Any JSON object. */
  metadata: unknown;
}

export interface VectorPage {
  vectors: VectorSummary[];
  nextToken: string | null;
}

export interface VectorDetail extends VectorSummary {
  data: number[];
}

export interface VectorMatch extends VectorSummary {
  distance: number | null;
}

export interface PutVectorInput {
  key: string;
  data: number[];
  metadata?: Record<string, unknown>;
}

export interface QueryVectorsInput {
  vector?: number[];
  vectorKey?: string;
  topK: number;
  filter?: Record<string, unknown>;
}
