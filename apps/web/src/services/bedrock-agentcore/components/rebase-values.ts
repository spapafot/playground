import { changedFields } from '../../../utils/changed-fields';

/**
 * The user's changes on top of a state that was changed elsewhere while the form was open, so the
 * next save puts back nothing that the user did not enter.
 */
export function rebaseValues<Values extends object>(
  opened: Values,
  edited: Values,
  stored: Values,
): Values {
  return { ...stored, ...changedFields(opened, edited) };
}
