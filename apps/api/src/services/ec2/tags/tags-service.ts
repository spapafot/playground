import {
  CreateTagsCommand,
  DeleteTagsCommand,
  type EC2Client,
  type TagDescription,
  paginateDescribeTags,
} from '@aws-sdk/client-ec2';
import type { Ec2Tag } from '../ec2-mappers.js';

export interface TagChanges {
  /** Keys to remove, whatever their current value. */
  removedKeys: string[];
  /** Tags to add or overwrite; unchanged tags are left out. */
  changedTags: Ec2Tag[];
}

export function toTag(description: TagDescription): Ec2Tag {
  return { key: description.Key ?? '', value: description.Value ?? '' };
}

export function diffTags(current: readonly Ec2Tag[], desired: readonly Ec2Tag[]): TagChanges {
  const currentValues = new Map(current.map((tag) => [tag.key, tag.value]));
  const desiredKeys = new Set(desired.map((tag) => tag.key));
  return {
    removedKeys: current.map((tag) => tag.key).filter((key) => !desiredKeys.has(key)),
    changedTags: desired.filter((tag) => currentValues.get(tag.key) !== tag.value),
  };
}

/** Tags of any EC2 resource by its ID (instance, volume, security group, and so on). */
export function createTagsService(getClient: () => EC2Client) {
  async function getTags(resourceId: string): Promise<Ec2Tag[]> {
    const tags: Ec2Tag[] = [];
    const pages = paginateDescribeTags(
      { client: getClient() },
      { Filters: [{ Name: 'resource-id', Values: [resourceId] }] },
    );
    for await (const page of pages) {
      tags.push(...(page.Tags ?? []).map(toTag));
    }
    return tags;
  }

  /** Replaces the resource's tag set with the given one, touching only what changed. */
  async function setTags(resourceId: string, desired: readonly Ec2Tag[]): Promise<void> {
    const { removedKeys, changedTags } = diffTags(await getTags(resourceId), desired);
    if (removedKeys.length > 0) {
      await getClient().send(
        new DeleteTagsCommand({
          Resources: [resourceId],
          // A tag without a value deletes the key whatever its value is
          Tags: removedKeys.map((key) => ({ Key: key })),
        }),
      );
    }
    if (changedTags.length > 0) {
      await getClient().send(
        new CreateTagsCommand({
          Resources: [resourceId],
          Tags: changedTags.map((tag) => ({ Key: tag.key, Value: tag.value })),
        }),
      );
    }
  }

  return { getTags, setTags };
}

export type TagsService = ReturnType<typeof createTagsService>;
