import { GetBucketTaggingCommand } from '@aws-sdk/client-s3';
import { TagResourceCommand, UntagResourceCommand } from '@aws-sdk/client-s3-control';
import { fromTagSet, isAwsError, type TagMap, toBucketArn, toTagSet } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { saveTagsChange, type TagsChange } from '../shared/tags-change.js';

const NO_TAGS_ERROR = 'NoSuchTagSet';

export async function getBucketTags(context: S3Context, bucket: string): Promise<TagMap> {
  try {
    const response = await context.s3().send(new GetBucketTaggingCommand({ Bucket: bucket }));
    return fromTagSet(response.TagSet);
  } catch (error) {
    if (isAwsError(error, NO_TAGS_ERROR)) return {};
    throw error;
  }
}

/**
 * The console uses these S3 Control operations for every bucket: S3 refuses PutBucketTagging and
 * DeleteBucketTagging while ABAC is on.
 */
export async function setBucketTags(
  context: S3Context,
  bucket: string,
  change: TagsChange,
): Promise<void> {
  const resource = {
    AccountId: await context.getAccountId(),
    ResourceArn: toBucketArn(bucket),
  };
  const client = context.s3Control();
  await saveTagsChange(await getBucketTags(context, bucket), change, {
    remove: (TagKeys) => client.send(new UntagResourceCommand({ ...resource, TagKeys })),
    set: (tags) => client.send(new TagResourceCommand({ ...resource, Tags: toTagSet(tags) })),
  });
}
