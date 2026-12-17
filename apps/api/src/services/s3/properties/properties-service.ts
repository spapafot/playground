import {
  DeleteBucketTaggingCommand,
  GetBucketEncryptionCommand,
  GetBucketTaggingCommand,
  GetBucketVersioningCommand,
  GetObjectLockConfigurationCommand,
  PutBucketTaggingCommand,
  PutBucketVersioningCommand,
} from '@aws-sdk/client-s3';
import { fromTagSet, loadSection, toTagSet, type Section, type TagMap } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';

export interface BucketVersioning {
  status: 'Enabled' | 'Suspended' | 'Disabled';
  mfaDelete: 'Enabled' | 'Disabled';
}

export interface BucketEncryption {
  type: string;
  bucketKeyEnabled: boolean;
}

export interface BucketProperties {
  versioning: Section<BucketVersioning>;
  tags: Section<TagMap>;
  encryption: Section<BucketEncryption | null>;
  objectLock: Section<{ enabled: boolean }>;
}

async function getVersioning(context: S3Context, bucket: string): Promise<BucketVersioning> {
  const response = await context.s3().send(new GetBucketVersioningCommand({ Bucket: bucket }));
  return { status: response.Status ?? 'Disabled', mfaDelete: response.MFADelete ?? 'Disabled' };
}

async function getBucketTags(context: S3Context, bucket: string): Promise<TagMap> {
  const response = await context.s3().send(new GetBucketTaggingCommand({ Bucket: bucket }));
  return fromTagSet(response.TagSet);
}

async function getEncryption(context: S3Context, bucket: string): Promise<BucketEncryption | null> {
  const response = await context.s3().send(new GetBucketEncryptionCommand({ Bucket: bucket }));
  const rule = response.ServerSideEncryptionConfiguration?.Rules?.[0];
  const type = rule?.ApplyServerSideEncryptionByDefault?.SSEAlgorithm;
  return type ? { type, bucketKeyEnabled: rule?.BucketKeyEnabled ?? false } : null;
}

async function getObjectLock(context: S3Context, bucket: string): Promise<{ enabled: boolean }> {
  const response = await context
    .s3()
    .send(new GetObjectLockConfigurationCommand({ Bucket: bucket }));
  return { enabled: response.ObjectLockConfiguration?.ObjectLockEnabled === 'Enabled' };
}

export async function getBucketProperties(
  context: S3Context,
  bucket: string,
): Promise<BucketProperties> {
  const [versioning, tags, encryption, objectLock] = await Promise.all([
    loadSection<BucketVersioning>(() => getVersioning(context, bucket), {
      status: 'Disabled',
      mfaDelete: 'Disabled',
    }),
    loadSection(() => getBucketTags(context, bucket), {}),
    loadSection(() => getEncryption(context, bucket), null),
    loadSection(() => getObjectLock(context, bucket), { enabled: false }),
  ]);
  return { versioning, tags, encryption, objectLock };
}

export async function setVersioning(
  context: S3Context,
  bucket: string,
  enabled: boolean,
): Promise<void> {
  await context.s3().send(
    new PutBucketVersioningCommand({
      Bucket: bucket,
      VersioningConfiguration: { Status: enabled ? 'Enabled' : 'Suspended' },
    }),
  );
}

export async function setBucketTags(
  context: S3Context,
  bucket: string,
  tags: TagMap,
): Promise<void> {
  const tagSet = toTagSet(tags);
  if (tagSet.length === 0) {
    await context.s3().send(new DeleteBucketTaggingCommand({ Bucket: bucket }));
    return;
  }
  await context
    .s3()
    .send(new PutBucketTaggingCommand({ Bucket: bucket, Tagging: { TagSet: tagSet } }));
}
