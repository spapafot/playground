import { VpcRequestError } from './vpc-errors.js';

export const CHANGED_SINCE_OPENED = 'CHANGED_SINCE_OPENED';

function isSameSet(left: readonly string[], right: readonly string[]): boolean {
  const leftKeys = new Set(left);
  const rightKeys = new Set(right);
  return leftKeys.size === rightKeys.size && [...leftKeys].every((key) => rightKeys.has(key));
}

/** `subject` begins the message, such as "The routes of rtb-1". */
export function changedSinceOpenedError(subject: string): VpcRequestError {
  return new VpcRequestError(
    CHANGED_SINCE_OPENED,
    `${subject} changed since you opened this page. Nothing was saved. Open the page again to see the current state.`,
  );
}

/**
 * An edit page sends its whole list, so an entry added elsewhere after the page opened would be
 * deleted without a word. Compares the list that the page showed with the one in EC2 just before
 * the write and answers 409 when they differ. The order of the entries does not matter.
 */
export function assertUnchanged(
  subject: string,
  current: readonly string[],
  previous: readonly string[],
): void {
  if (!isSameSet(current, previous)) throw changedSinceOpenedError(subject);
}

/**
 * A change of settings that EC2 takes together, such as the group and the format of a log. The
 * ones that the page left out come from EC2, so that it cannot write back an older value. Only a
 * change with all of them can turn on what is off now.
 */
export function completeChange<Settings extends object>(
  subject: string,
  keys: ReadonlyArray<keyof Settings>,
  change: Partial<Settings>,
  current: Settings | null,
): Settings {
  if (!current && keys.some((key) => change[key] === undefined)) {
    throw changedSinceOpenedError(subject);
  }
  return { ...current, ...change } as Settings;
}
