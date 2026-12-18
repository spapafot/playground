import {
  DeleteVectorsCommand,
  GetVectorsCommand,
  ListVectorsCommand,
  PutVectorsCommand,
  QueryVectorsCommand,
  type PutInputVector,
} from '@aws-sdk/client-s3vectors';
import { collectPages, notFound } from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import type { VectorIndexId } from './vector-indexes-service.js';

type Metadata = PutInputVector['metadata'];

/** Metadata is any JSON object; null when the vector has none. */
export interface VectorSummary {
  key: string;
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
  /** The numbers to compare with, or the key of a stored vector to take them from. */
  vector?: number[];
  vectorKey?: string;
  /** Full-text search in one metadata field; alone, or together with a vector for hybrid. */
  text?: { text: string; metadataKey: string };
  topK: number;
  filter?: Record<string, unknown>;
}

/** One page without the numbers, which can be 4,096 per vector. */
export async function listVectors(
  context: S3AreaContext,
  id: VectorIndexId,
  maxResults: number,
  nextToken?: string,
): Promise<VectorPage> {
  const page = await context
    .s3Vectors()
    .send(new ListVectorsCommand({ ...id, maxResults, nextToken, returnMetadata: true }));
  return {
    vectors: (page.vectors ?? []).map(({ key = '', metadata }) => ({
      key,
      metadata: metadata ?? null,
    })),
    nextToken: page.nextToken ?? null,
  };
}

export async function getVector(
  context: S3AreaContext,
  id: VectorIndexId,
  key: string,
): Promise<VectorDetail> {
  const response = await context
    .s3Vectors()
    .send(new GetVectorsCommand({ ...id, keys: [key], returnData: true, returnMetadata: true }));
  const [vector] = response.vectors ?? [];
  if (!vector) throw notFound('NotFoundException', `The vector ${key} does not exist.`);
  return { key, data: vector.data?.float32 ?? [], metadata: vector.metadata ?? null };
}

/** Adds the vector, or replaces the one with the same key. */
export async function putVector(
  context: S3AreaContext,
  id: VectorIndexId,
  { key, data, metadata }: PutVectorInput,
): Promise<void> {
  await context.s3Vectors().send(
    new PutVectorsCommand({
      ...id,
      vectors: [{ key, data: { float32: data }, metadata: metadata as Metadata }],
    }),
  );
}

export async function deleteVectors(
  context: S3AreaContext,
  id: VectorIndexId,
  keys: string[],
): Promise<void> {
  await context.s3Vectors().send(new DeleteVectorsCommand({ ...id, keys }));
}

export async function queryVectors(
  context: S3AreaContext,
  id: VectorIndexId,
  { vector, vectorKey, text, topK, filter }: QueryVectorsInput,
): Promise<VectorMatch[]> {
  const float32 = vectorKey ? (await getVector(context, id, vectorKey)).data : vector;
  // S3 returns up to 100 results a page, so a larger top K takes several requests
  const matches = await collectPages(async (nextToken) => {
    const response = await context.s3Vectors().send(
      new QueryVectorsCommand({
        ...id,
        topK,
        queryVector: float32 ? { float32 } : undefined,
        queryTexts: text ? [text] : undefined,
        filter: filter as Metadata,
        returnDistance: true,
        returnMetadata: true,
        nextToken,
      }),
    );
    return { items: response.vectors, nextToken: response.nextToken };
  });
  return matches.map(({ key = '', distance, metadata }) => ({
    key,
    distance: distance ?? null,
    metadata: metadata ?? null,
  }));
}
