import {
  ListTagsForResourceCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-s3-control';
import { diffTags } from '../../shared/tags.js';
import { fromS3Tags, toS3Tags, type TagMap } from './s3-area-common.js';
import type { S3AreaContext } from './s3-area-context.js';

/** Tags of an access point, an access grants resource or a directory bucket, by its ARN. */
export async function getControlTags(context: S3AreaContext, resourceArn: string): Promise<TagMap> {
  const response = await context.s3Control().send(
    new ListTagsForResourceCommand({
      AccountId: await context.accountId(),
      ResourceArn: resourceArn,
    }),
  );
  return fromS3Tags(response.Tags);
}

/** Makes the resource's tags equal to the given set. */
export async function setControlTags(
  context: S3AreaContext,
  resourceArn: string,
  tags: TagMap,
): Promise<void> {
  const AccountId = await context.accountId();
  const client = context.s3Control();
  const { removedKeys, changedTags } = diffTags(await getControlTags(context, resourceArn), tags);
  if (removedKeys.length > 0) {
    await client.send(
      new UntagResourceCommand({ AccountId, ResourceArn: resourceArn, TagKeys: removedKeys }),
    );
  }
  if (Object.keys(changedTags).length > 0) {
    await client.send(
      new TagResourceCommand({ AccountId, ResourceArn: resourceArn, Tags: toS3Tags(changedTags) }),
    );
  }
}
