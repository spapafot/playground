export interface TagDiff {
  /** Keys to remove with UntagResource. */
  removedKeys: string[];
  /** New keys and keys whose value changed, to set with TagResource. */
  changedTags: Record<string, string>;
}

/**
 * The calls that turn a resource's tags into the desired set, for routes that take the full tag
 * map the way the console's Manage tags page saves it.
 */
export function diffTags(
  current: Record<string, string>,
  desired: Record<string, string>,
): TagDiff {
  return {
    removedKeys: Object.keys(current).filter((key) => !(key in desired)),
    changedTags: Object.fromEntries(
      Object.entries(desired).filter(([key, value]) => current[key] !== value),
    ),
  };
}
