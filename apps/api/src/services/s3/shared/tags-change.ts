import { diffTags } from '../../shared/tags.js';
import { withRollback } from '../../shared/with-rollback.js';

type TagMap = Record<string, string>;

/** What a form sends: its full tag map, and the one it was opened with. */
export interface TagsChange {
  tags: TagMap;
  loaded?: TagMap;
}

/** The calls of a service that adds and removes single tags. */
interface TagCalls {
  remove: (tagKeys: string[]) => Promise<unknown>;
  set: (tags: TagMap) => Promise<unknown>;
}

/**
 * Saves only what the user changed. S3 takes the removed and the changed tags in two calls, so the
 * removed ones come back when the second call fails.
 */
export async function saveTagsChange(
  current: TagMap,
  { tags, loaded }: TagsChange,
  { remove, set }: TagCalls,
): Promise<void> {
  const { removedKeys, changedTags } = diffTags(current, tags, loaded);
  await withRollback(async (onFailure) => {
    // Removing first keeps a full tag set from going over the limit halfway
    if (removedKeys.length > 0) {
      await remove(removedKeys);
      onFailure(() => set(Object.fromEntries(removedKeys.map((key) => [key, current[key] ?? '']))));
    }
    if (Object.keys(changedTags).length > 0) await set(changedTags);
  });
}

/** The whole set after the change, for calls that replace every tag. */
export function applyTagsChange(current: TagMap, { tags, loaded }: TagsChange): TagMap {
  const { removedKeys, changedTags } = diffTags(current, tags, loaded);
  const kept = Object.entries(current).filter(([key]) => !removedKeys.includes(key));
  return { ...Object.fromEntries(kept), ...changedTags };
}
