import {
  CreateVectorBucketCommand,
  DeleteVectorBucketCommand,
  DeleteVectorBucketPolicyCommand,
  GetVectorBucketCommand,
  GetVectorBucketPolicyCommand,
  ListTagsForResourceCommand,
  ListVectorBucketsCommand,
  PutVectorBucketPolicyCommand,
  TagResourceCommand,
  UntagResourceCommand,
  type EncryptionConfiguration,
} from '@aws-sdk/client-s3vectors';
import { toEncryption, type Encryption, type EncryptionInput } from '../shared/encryption.js';
import {
  collectPages,
  assertPolicyUnchanged,
  hasErrorName,
  nullWhenMissing,
  toIso,
  type TagMap,
} from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import type { ServerAccessLogging } from '../shared/server-access-logging.js';
import { getVectorBucketLogging } from './vector-bucket-logging.js';

export interface VectorBucketSummary {
  name: string;
  arn: string;
  region: string;
  creationDate: string | null;
}

export interface VectorBucketDetail extends VectorBucketSummary {
  /** The mode of new indexes: ENHANCED, or CLASSIC for buckets made before enhanced mode. */
  defaultIndexMode: string;
  logging: ServerAccessLogging | null;
  encryption: Encryption;
  policy: string | null;
  tags: TagMap;
}

export interface CreateVectorBucketInput {
  name: string;
  encryption?: EncryptionInput;
  tags?: TagMap;
}

export function toSdkEncryption(
  encryption: EncryptionInput | undefined,
): EncryptionConfiguration | undefined {
  if (!encryption) return undefined;
  return encryption.type === 'aws:kms'
    ? { sseType: 'aws:kms', kmsKeyArn: encryption.kmsKeyId }
    : { sseType: 'AES256' };
}

export async function listVectorBuckets(context: S3AreaContext): Promise<VectorBucketSummary[]> {
  const buckets = await collectPages(async (nextToken) => {
    const page = await context.s3Vectors().send(new ListVectorBucketsCommand({ nextToken }));
    return { items: page.vectorBuckets, nextToken: page.nextToken };
  });
  return buckets.map((bucket) => ({
    name: bucket.vectorBucketName ?? '',
    arn: bucket.vectorBucketArn ?? '',
    region: context.region,
    creationDate: toIso(bucket.creationTime),
  }));
}

export async function getVectorTags(context: S3AreaContext, arn: string): Promise<TagMap> {
  const response = await context
    .s3Vectors()
    .send(new ListTagsForResourceCommand({ resourceArn: arn }));
  return response.tags ?? {};
}

/** Makes the tags of a vector bucket or an index equal to the given ones. */
export async function setVectorTags(
  context: S3AreaContext,
  arn: string,
  tags: TagMap,
): Promise<void> {
  const current = await getVectorTags(context, arn);
  const tagKeys = Object.keys(current).filter((key) => !(key in tags));
  if (tagKeys.length > 0) {
    await context.s3Vectors().send(new UntagResourceCommand({ resourceArn: arn, tagKeys }));
  }
  if (Object.keys(tags).length > 0) {
    await context.s3Vectors().send(new TagResourceCommand({ resourceArn: arn, tags }));
  }
}

function getPolicy(context: S3AreaContext, name: string): Promise<string | null> {
  return nullWhenMissing(
    async () => {
      const response = await context
        .s3Vectors()
        .send(new GetVectorBucketPolicyCommand({ vectorBucketName: name }));
      return response.policy ?? null;
    },
    (error) => hasErrorName(error, 'NotFoundException'),
  );
}

export async function getVectorBucket(
  context: S3AreaContext,
  name: string,
): Promise<VectorBucketDetail> {
  const client = context.s3Vectors();
  const { vectorBucket } = await client.send(
    new GetVectorBucketCommand({ vectorBucketName: name }),
  );
  const arn = vectorBucket?.vectorBucketArn ?? '';
  const [policy, tags, logging] = await Promise.all([
    getPolicy(context, name),
    getVectorTags(context, arn),
    getVectorBucketLogging(context, name),
  ]);
  return {
    name,
    arn,
    region: context.region,
    creationDate: toIso(vectorBucket?.creationTime),
    defaultIndexMode: vectorBucket?.defaultIndexMode ?? '',
    logging,
    encryption: toEncryption(
      vectorBucket?.encryptionConfiguration?.sseType,
      vectorBucket?.encryptionConfiguration?.kmsKeyArn,
    ),
    policy,
    tags,
  };
}

export async function createVectorBucket(
  context: S3AreaContext,
  { name, encryption, tags }: CreateVectorBucketInput,
): Promise<VectorBucketDetail> {
  await context.s3Vectors().send(
    new CreateVectorBucketCommand({
      vectorBucketName: name,
      encryptionConfiguration: toSdkEncryption(encryption),
      tags,
    }),
  );
  return getVectorBucket(context, name);
}

export async function deleteVectorBucket(context: S3AreaContext, name: string): Promise<void> {
  await context.s3Vectors().send(new DeleteVectorBucketCommand({ vectorBucketName: name }));
}

export async function putVectorBucketPolicy(
  context: S3AreaContext,
  name: string,
  policy: string,
  loaded?: string | null,
): Promise<void> {
  await assertPolicyUnchanged(`The policy of the vector bucket "${name}"`, loaded, () =>
    getPolicy(context, name),
  );
  await context
    .s3Vectors()
    .send(new PutVectorBucketPolicyCommand({ vectorBucketName: name, policy }));
}

export async function deleteVectorBucketPolicy(
  context: S3AreaContext,
  name: string,
): Promise<void> {
  await context.s3Vectors().send(new DeleteVectorBucketPolicyCommand({ vectorBucketName: name }));
}

export async function setVectorBucketTags(
  context: S3AreaContext,
  name: string,
  tags: TagMap,
): Promise<void> {
  const { vectorBucket } = await context
    .s3Vectors()
    .send(new GetVectorBucketCommand({ vectorBucketName: name }));
  await setVectorTags(context, vectorBucket?.vectorBucketArn ?? '', tags);
}
