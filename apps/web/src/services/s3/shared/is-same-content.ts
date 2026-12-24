import { hashKey } from '@tanstack/react-query';

/**
 * By content, so a value that a form rebuilt without a change counts as the same. A form that
 * changed nothing sends nothing: a save of the same could undo a change made elsewhere.
 */
export function isSameContent(first: unknown, second: unknown): boolean {
  return hashKey([first]) === hashKey([second]);
}
