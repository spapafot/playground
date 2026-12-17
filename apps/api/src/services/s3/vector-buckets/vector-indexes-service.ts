import {
  CreateIndexCommand,
  DeleteIndexCommand,
  GetIndexCommand,
  ListIndexesCommand,
  type DistanceMetric,
} from '@aws-sdk/client-s3vectors';
import { toEncryption, type Encryption, type EncryptionInput } from '../shared/encryption.js';
import { collectPages, toIso, type TagMap } from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import { getVectorTags, setVectorTags, toSdkEncryption } from './vector-buckets-service.js';

export interface VectorIndexSummary {
  name: string;
  arn: string;
  creationDate: string | null;
}

export interface VectorIndexDetail extends VectorIndexSummary {
  bucketName: string;
  dataType: string;
  dimension: number | null;
  distanceMetric: string;
  nonFilterableMetadataKeys: string[];
  encryption: Encryption;
  tags: TagMap;
}

export interface VectorIndexId {
  vectorBucketName: string;
  indexName: string;
}

export interface CreateVectorIndexInput {
  name: string;
  dimension: number;
  distanceMetric: DistanceMetric;
  nonFilterableMetadataKeys?: string[];
  encryption?: EncryptionInput;
  tags?: TagMap;
}

export async function listVectorIndexes(
  context: S3AreaContext,
  vectorBucketName: string,
): Promise<VectorIndexSummary[]> {
  const indexes = await collectPages(async (nextToken) => {
    const page = await context
      .s3Vectors()
      .send(new ListIndexesCommand({ vectorBucketName, nextToken }));
    return { items: page.indexes, nextToken: page.nextToken };
  });
  return indexes.map((index) => ({
    name: index.indexName ?? '',
    arn: index.indexArn ?? '',
    creationDate: toIso(index.creationTime),
  }));
}

export async function getVectorIndex(
  context: S3AreaContext,
  id: VectorIndexId,
): Promise<VectorIndexDetail> {
  const { index } = await context.s3Vectors().send(new GetIndexCommand(id));
  const arn = index?.indexArn ?? '';
  return {
    name: id.indexName,
    bucketName: id.vectorBucketName,
    arn,
    creationDate: toIso(index?.creationTime),
    dataType: index?.dataType ?? '',
    dimension: index?.dimension ?? null,
    distanceMetric: index?.distanceMetric ?? '',
    nonFilterableMetadataKeys: index?.metadataConfiguration?.nonFilterableMetadataKeys ?? [],
    encryption: toEncryption(
      index?.encryptionConfiguration?.sseType,
      index?.encryptionConfiguration?.kmsKeyArn,
    ),
    tags: await getVectorTags(context, arn),
  };
}

export async function createVectorIndex(
  context: S3AreaContext,
  vectorBucketName: string,
  input: CreateVectorIndexInput,
): Promise<VectorIndexDetail> {
  const id = { vectorBucketName, indexName: input.name };
  const nonFilterableMetadataKeys = input.nonFilterableMetadataKeys ?? [];
  await context.s3Vectors().send(
    new CreateIndexCommand({
      ...id,
      dataType: 'float32',
      dimension: input.dimension,
      distanceMetric: input.distanceMetric,
      metadataConfiguration:
        nonFilterableMetadataKeys.length > 0 ? { nonFilterableMetadataKeys } : undefined,
      encryptionConfiguration: toSdkEncryption(input.encryption),
      tags: input.tags,
    }),
  );
  return getVectorIndex(context, id);
}

export async function deleteVectorIndex(context: S3AreaContext, id: VectorIndexId): Promise<void> {
  await context.s3Vectors().send(new DeleteIndexCommand(id));
}

export async function setVectorIndexTags(
  context: S3AreaContext,
  id: VectorIndexId,
  tags: TagMap,
): Promise<void> {
  const { index } = await context.s3Vectors().send(new GetIndexCommand(id));
  await setVectorTags(context, index?.indexArn ?? '', tags);
}
