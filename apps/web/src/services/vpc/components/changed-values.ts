/** What a form returns instead of an input when the user changed nothing: it closes, and sends nothing. */
export const UNCHANGED = Symbol('unchanged');
export type Unchanged = typeof UNCHANGED;

/** Whether two inputs are equal, which have their fields and entries in the same order. */
export function isSameValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * The settings that the user changed. `opened` is what the form was filled from, kept with
 * `useState`: a reload in the background can bring other values, and a form that compares itself
 * with those would write its old ones back.
 */
export function changedValues<Values extends object>(
  opened: Partial<Values>,
  next: Values,
): Partial<Values> {
  const isChanged = (key: string) =>
    !isSameValue(opened[key as keyof Values], next[key as keyof Values]);
  return Object.fromEntries(
    Object.entries(next).filter(([key]) => isChanged(key)),
  ) as Partial<Values>;
}

/** The changes to send, or UNCHANGED when there are none. */
export function orUnchanged<Changes extends object>(changes: Changes): Changes | Unchanged {
  return Object.values(changes).some((value) => value !== undefined) ? changes : UNCHANGED;
}

/**
 * The change of settings that belong together, such as the group and the format of a log. The API
 * completes it with the current ones. Settings that were off go whole, and null turns them off.
 */
export function changedTogether<Values extends object>(
  opened: Values | null | undefined,
  next: Values | null,
): Partial<Values> | null {
  return opened && next ? changedValues<Values>(opened, next) : next;
}
