import {
  type CloudFrontClient,
  ListTagsForResourceCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-cloudfront';
import { saveTags, type TagMap, type TagsChange } from '../../shared/save-tags.js';

/** The console keeps the name of a distribution in this tag. */
export const NAME_TAG = 'Name';

export async function readTags(client: CloudFrontClient, arn: string): Promise<TagMap> {
  const { Tags } = await client.send(new ListTagsForResourceCommand({ Resource: arn }));
  return Object.fromEntries((Tags?.Items ?? []).map((tag) => [tag.Key ?? '', tag.Value ?? '']));
}

export function toTagItems(tags: TagMap): { Items: { Key: string; Value: string }[] } {
  return { Items: Object.entries(tags).map(([Key, Value]) => ({ Key, Value })) };
}

export async function changeTags(
  client: CloudFrontClient,
  arn: string,
  change: TagsChange,
): Promise<void> {
  await saveTags(await readTags(client, arn), change, {
    remove: (keys) =>
      client.send(new UntagResourceCommand({ Resource: arn, TagKeys: { Items: keys } })),
    set: (tags) => client.send(new TagResourceCommand({ Resource: arn, Tags: toTagItems(tags) })),
  });
}
