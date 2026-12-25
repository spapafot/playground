import {
  ListTagsForResourceCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-s3-control';
import { fromS3Tags, toS3Tags, type TagMap } from './s3-area-common.js';
import type { S3AreaContext } from './s3-area-context.js';
import { saveTagsChange, type TagsChange } from './tags-change.js';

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

export async function setControlTags(
  context: S3AreaContext,
  resourceArn: string,
  change: TagsChange,
): Promise<void> {
  const resource = { AccountId: await context.accountId(), ResourceArn: resourceArn };
  const client = context.s3Control();
  await saveTagsChange(await getControlTags(context, resourceArn), change, {
    remove: (TagKeys) => client.send(new UntagResourceCommand({ ...resource, TagKeys })),
    set: (tags) => client.send(new TagResourceCommand({ ...resource, Tags: toS3Tags(tags) })),
  });
}
