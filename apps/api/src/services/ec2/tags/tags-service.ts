import {
  CreateTagsCommand,
  DeleteTagsCommand,
  type EC2Client,
  type TagDescription,
  paginateDescribeTags,
} from '@aws-sdk/client-ec2';
import type { Ec2Tag } from '../ec2-mappers.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';

const DRY_RUN_PASSED = 'DryRunOperation';
const ANY_TAG = { Key: 'Name', Value: '' };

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

  async function createTags(resourceId: string, tags: readonly Ec2Tag[]): Promise<void> {
    if (tags.length === 0) return;
    await getClient().send(
      new CreateTagsCommand({
        Resources: [resourceId],
        Tags: tags.map((tag) => ({ Key: tag.key, Value: tag.value })),
      }),
    );
  }

  /** Neither DescribeTags nor DeleteTags says that a resource is gone, only CreateTags does. */
  async function assertExists(resourceId: string): Promise<void> {
    try {
      await getClient().send(
        new CreateTagsCommand({ Resources: [resourceId], Tags: [ANY_TAG], DryRun: true }),
      );
    } catch (error) {
      if (error instanceof Error && error.name === DRY_RUN_PASSED) return;
      throw error;
    }
  }

  /**
   * Makes the tag set the desired one, touching only what changed. `loaded` is the set that the
   * page showed: tags added or changed elsewhere since then stay as they are.
   */
  async function setTags(
    resourceId: string,
    desired: readonly Ec2Tag[],
    loaded?: readonly Ec2Tag[],
  ): Promise<void> {
    const current = await getTags(resourceId);
    const { removedKeys, changedTags } = diffTags(loaded ?? current, desired);
    if (current.length === 0 && changedTags.length === 0) return assertExists(resourceId);
    const removedTags = current.filter((tag) => removedKeys.includes(tag.key));
    const leftoverText = `The tags that were removed from ${resourceId} could not be put back.`;
    await withReportedRollback(leftoverText, async (onFailure) => {
      // Deleted first, so that a resource with the maximum number of tags can swap one
      if (removedTags.length > 0) {
        await getClient().send(
          new DeleteTagsCommand({
            Resources: [resourceId],
            // A tag without a value deletes the key whatever its value is
            Tags: removedTags.map((tag) => ({ Key: tag.key })),
          }),
        );
        onFailure(() => createTags(resourceId, removedTags));
      }
      await createTags(resourceId, changedTags);
    });
  }

  return { getTags, setTags };
}

export type TagsService = ReturnType<typeof createTagsService>;
