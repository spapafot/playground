import { diffTags } from './tags.js';
import { withRollback } from './with-rollback.js';

export type TagMap = Record<string, string>;

/** What a form sends: its full tag map, and the one it was opened with. */
export interface TagsChange {
  tags: TagMap;
  loaded?: TagMap;
}

/** The two calls of a service that takes the removed and the changed tags apart. */
interface TagCalls {
  remove: (keys: string[]) => Promise<unknown>;
  set: (tags: TagMap) => Promise<unknown>;
}

/**
 * Saves only what the user changed in the tags of a form. The removed tags come back when the
 * changed ones are refused, so a failed save leaves the tags as they were.
 */
export async function saveTags(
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

/** The whole set of tags after the change, for calls that replace every tag. */
export function applyTagsChange(current: TagMap, { tags, loaded }: TagsChange): TagMap {
  const { removedKeys, changedTags } = diffTags(current, tags, loaded);
  const kept = Object.entries(current).filter(([key]) => !removedKeys.includes(key));
  return { ...Object.fromEntries(kept), ...changedTags };
}
