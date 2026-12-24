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
