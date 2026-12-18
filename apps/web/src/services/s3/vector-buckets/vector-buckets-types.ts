import type { TagMap } from '../s3-types';
import type { EncryptionChoice } from '../shared/EncryptionFields';
import type { StoredEncryption } from '../shared/EncryptionSection';
import type { ServerAccessLogging } from '../shared/server-access-logging';

export interface VectorBucketSummary {
  name: string;
  arn: string;
  region: string;
  creationDate: string | null;
}

export interface VectorBucketDetail extends VectorBucketSummary {
  /** ENHANCED, or CLASSIC for buckets made before enhanced mode. */
  defaultIndexMode: string;
  logging: ServerAccessLogging | null;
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
  indexMode: string;
  nonFilterableMetadataKeys: string[];
  textSearchFields: TextSearchField[];
  encryption: StoredEncryption;
  tags: TagMap;
}

/** The languages S3 Vectors has a text analyzer for. */
export const TEXT_SEARCH_LANGUAGES = [
  'de',
  'en',
  'es',
  'fr',
  'it',
  'ja',
  'ko',
  'nl',
  'pt',
  'zh',
] as const;

export type TextSearchLanguage = (typeof TEXT_SEARCH_LANGUAGES)[number];

export interface TextSearchFieldInput {
  metadataKey: string;
  /** Null for the language-neutral analyzer. */
  language: TextSearchLanguage | null;
}

export interface TextSearchField {
  metadataKey: string;
  language: string | null;
  /** BUILDING while S3 indexes the existing values, then ACTIVE. */
  status: string;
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
  textSearchFields: TextSearchFieldInput[];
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
  text?: { text: string; metadataKey: string };
  topK: number;
  filter?: Record<string, unknown>;
}
