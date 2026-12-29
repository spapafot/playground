import { isDeepStrictEqual } from 'node:util';
import { changedSinceOpenedError } from '../shared/loaded-state.js';
import type { Edit } from '../shared/merge-edit.js';

/**
 * Refuses a save when the user and somebody else both changed one of these fields. mergeEdit does
 * so too, but takes a change of only blanks for none, and in a TXT value every blank counts.
 */
export function assertExactFields<Settings extends object>(
  subject: string,
  { current, edited, loaded }: Required<Edit<Settings>>,
  fields: readonly (keyof Settings)[],
): void {
  const isInConflict = fields.some(
    (field) =>
      !isDeepStrictEqual(loaded[field], edited[field]) &&
      !isDeepStrictEqual(loaded[field], current[field]) &&
      !isDeepStrictEqual(edited[field], current[field]),
  );
  if (isInConflict) throw changedSinceOpenedError(subject);
}
