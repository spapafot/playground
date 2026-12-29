import { changedSinceOpenedError } from '../../shared/loaded-state.js';

interface DescriptionEdit {
  description: string | null;
  loaded: { description: string | null };
}

/**
 * The description to save: the user's when they changed it, or else the stored one. Refused when
 * somebody else changed it to another text. WAF answers with an empty text when there is none.
 */
export function mergeDescription(
  subject: string,
  stored: string | undefined,
  { description: edited, loaded: { description: loaded } }: DescriptionEdit,
): string | undefined {
  const current = stored || null;
  if (edited === loaded || edited === current) return stored;
  if (current !== loaded) throw changedSinceOpenedError(`The description of ${subject}`);
  return edited ?? '';
}
