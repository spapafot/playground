/** A value for each new or changed key, null for each removed one. */
export type MapChanges<Value> = Record<string, Value | null>;

/**
 * What a form changed in a map since it was opened with `loaded`, or undefined without a change.
 * The API leaves the keys alone that this does not name, so a key that was added or changed
 * elsewhere stays.
 */
export function mapChanges<Value>(
  loaded: Record<string, Value>,
  edited: Record<string, Value>,
): MapChanges<Value> | undefined {
  const removed = Object.keys(loaded).filter((key) => !(key in edited));
  const changed = Object.entries(edited).filter(([key, value]) => loaded[key] !== value);
  if (removed.length === 0 && changed.length === 0) return undefined;
  return Object.fromEntries<Value | null>([
    ...removed.map((key) => [key, null] as const),
    ...changed,
  ]);
}

/** The changes without the parts that did not change, or null when nothing did. */
export function definedChanges<Changes extends object>(changes: Changes): Changes | null {
  const defined = Object.entries(changes).filter(([, value]) => value !== undefined);
  return defined.length === 0 ? null : (Object.fromEntries(defined) as Changes);
}
