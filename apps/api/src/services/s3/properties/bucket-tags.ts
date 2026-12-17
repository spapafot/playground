import { GetBucketTaggingCommand } from '@aws-sdk/client-s3';
import { TagResourceCommand, UntagResourceCommand } from '@aws-sdk/client-s3-control';
import { fromTagSet, type TagMap, toTagSet } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';

const NO_TAGS_ERROR = 'NoSuchTagSet';

export async function getBucketTags(context: S3Context, bucket: string): Promise<TagMap> {
  try {
    const response = await context.s3().send(new GetBucketTaggingCommand({ Bucket: bucket }));
    return fromTagSet(response.TagSet);
  } catch (error) {
    if (error instanceof Error && error.name === NO_TAGS_ERROR) return {};
    throw error;
  }
}

/**
 * Replaces the bucket's tags. The console uses these S3 Control operations for every bucket: S3
 * refuses PutBucketTagging and DeleteBucketTagging while ABAC is on.
 */
export async function setBucketTags(
  context: S3Context,
  bucket: string,
  tags: TagMap,
): Promise<void> {
  const current = await getBucketTags(context, bucket);
  const changedTags = Object.entries(tags).filter(([key, value]) => current[key] !== value);
  const removedKeys = Object.keys(current).filter((key) => !(key in tags));
  if (changedTags.length === 0 && removedKeys.length === 0) return;

  const resource = {
    AccountId: await context.getAccountId(),
    ResourceArn: `arn:aws:s3:::${bucket}`,
  };
  // Removing first keeps a full tag set from going over the limit halfway
  if (removedKeys.length > 0) {
    await context.s3Control().send(new UntagResourceCommand({ ...resource, TagKeys: removedKeys }));
  }
  if (changedTags.length > 0) {
    await context
      .s3Control()
      .send(
        new TagResourceCommand({ ...resource, Tags: toTagSet(Object.fromEntries(changedTags)) }),
      );
  }
}
