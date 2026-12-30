import {
  ChangeTagsForResourceCommand,
  ListTagsForResourceCommand,
  ListTagsForResourcesCommand,
  type Route53Client,
  type Tag,
  type TagResourceType,
} from '@aws-sdk/client-route-53';
import { readEach } from '../../shared/read-each.js';
import type { TagMap, TagsChange } from '../../shared/save-tags.js';
import { diffTags } from '../../shared/tags.js';
import { withRollback } from '../../shared/with-rollback.js';

/** The most tags, and the most resources, that Route 53 takes in one call. */
const ITEMS_PER_CALL = 10;

function toTagMap(tags: Tag[] | undefined): TagMap {
  return Object.fromEntries((tags ?? []).map((tag) => [tag.Key ?? '', tag.Value ?? '']));
}

function toTags(entries: Array<[string, string]>): Tag[] {
  return entries.map(([Key, Value]) => ({ Key, Value }));
}

function chunk<Item>(items: readonly Item[]): Item[][] {
  const chunkCount = Math.ceil(items.length / ITEMS_PER_CALL);
  return Array.from({ length: chunkCount }, (_, index) =>
    items.slice(index * ITEMS_PER_CALL, (index + 1) * ITEMS_PER_CALL),
  );
}

export function createTagsService(getClient: () => Route53Client) {
  async function readTags(type: TagResourceType, resourceId: string): Promise<TagMap> {
    const response = await getClient().send(
      new ListTagsForResourceCommand({ ResourceType: type, ResourceId: resourceId }),
    );
    return toTagMap(response.ResourceTagSet?.Tags);
  }

  /** The tags of many resources by their ID, for lists that show a name from a tag. */
  async function readTagsOf(
    type: TagResourceType,
    resourceIds: readonly string[],
  ): Promise<Map<string, TagMap>> {
    const pages = await readEach(chunk(resourceIds), (ids) =>
      getClient().send(new ListTagsForResourcesCommand({ ResourceType: type, ResourceIds: ids })),
    );
    return new Map(
      pages
        .flatMap((page) => page.ResourceTagSets ?? [])
        .map((set) => [set.ResourceId ?? '', toTagMap(set.Tags)]),
    );
  }

  /** Saves what the user changed. When a later call is refused, the earlier ones are taken back. */
  async function saveTags(
    type: TagResourceType,
    resourceId: string,
    { tags, loaded }: TagsChange,
  ): Promise<void> {
    const current = await readTags(type, resourceId);
    const { removedKeys, changedTags } = diffTags(current, tags, loaded);
    const removedChunks = chunk(removedKeys);
    const changedChunks = chunk(Object.entries(changedTags));
    const change = (removed: string[], changed: Array<[string, string]>) =>
      getClient().send(
        new ChangeTagsForResourceCommand({
          ResourceType: type,
          ResourceId: resourceId,
          RemoveTagKeys: removed.length > 0 ? removed : undefined,
          AddTags: changed.length > 0 ? toTags(changed) : undefined,
        }),
      );
    await withRollback(async (onFailure) => {
      for (let index = 0; index < Math.max(removedChunks.length, changedChunks.length); index++) {
        const removed = removedChunks[index] ?? [];
        const changed = changedChunks[index] ?? [];
        await change(removed, changed);
        onFailure(async () => {
          const keys = [...removed, ...changed.map(([key]) => key)];
          const addedKeys = keys.filter((key) => !Object.hasOwn(current, key));
          if (addedKeys.length > 0) await change(addedKeys, []);
          const storedTags = keys
            .filter((key) => Object.hasOwn(current, key))
            .map((key): [string, string] => [key, current[key] ?? '']);
          for (const tagChunk of chunk(storedTags)) await change([], tagChunk);
        });
      }
    });
  }

  return { readTags, readTagsOf, saveTags };
}

export type TagsService = ReturnType<typeof createTagsService>;
