/** AWS keeps keys with this prefix, in any case, for its own tags in every service. */
export const RESERVED_TAG_PREFIX = 'aws:';

export interface TagDiff {
  /** Keys to remove with UntagResource. */
  removedKeys: string[];
  /** New keys and keys whose value changed, to set with TagResource. */
  changedTags: Record<string, string>;
}

/** Tags AWS sets itself, which users can't add, change or remove. */
export function isReservedTagKey(key: string): boolean {
  return key.toLowerCase().startsWith(RESERVED_TAG_PREFIX);
}

/**
 * The calls that save the tags of a form, which sends its full tag map. `loaded` is the map that
 * the page was opened with: only what the user changed in it is saved, so a tag that was added,
 * changed or removed elsewhere since then stays that way. Without it, the desired map replaces the
 * current one. The tags of AWS itself always stay, because no form sends them.
 */
export function diffTags(
  current: Readonly<Record<string, string>>,
  desired: Readonly<Record<string, string>>,
  loaded: Readonly<Record<string, string>> = current,
): TagDiff {
  return {
    removedKeys: Object.keys(loaded).filter(
      (key) =>
        !isReservedTagKey(key) && !Object.hasOwn(desired, key) && Object.hasOwn(current, key),
    ),
    changedTags: Object.fromEntries(
      Object.entries(desired).filter(
        ([key, value]) => loaded[key] !== value && current[key] !== value,
      ),
    ),
  };
}
