import { changedFields } from '../../../utils/changed-fields';
import { errorsOfChanges } from '../../../utils/edited-form';

/**
 * The two states of an edit form that hold stored values: the one of the first opening, and the one
 * that is stored now, which a change made elsewhere can have made newer. A field that was empty at
 * first counts as it is stored now: it was filled elsewhere, and to empty it again is a change.
 */
export function storedStates<Values extends object>(firstOpened: Values, opened: Values): Values[] {
  const filled = Object.entries(firstOpened).filter(([, value]) => value !== '');
  return [{ ...opened, ...(Object.fromEntries(filled) as Partial<Values>) }, opened];
}

/**
 * Answers whether the user changed one of the fields, given together when they are one setting.
 * What one of the `stored` states has is not a change of the user.
 */
export function editsOf<Values extends object>(
  values: Values,
  stored: readonly Values[],
): (...fields: (keyof Values)[]) => boolean {
  const changes = stored.map((state) => changedFields(state, values));
  return (...fields) => changes.every((edits) => fields.some((field) => field in edits));
}

/**
 * The errors of an edit form about what the user changed: the service works with the values of the
 * `stored` states, so they must not block another change. `sources` as in errorsOfChanges.
 */
export function errorsOfEdits<Errors extends object, Values extends object>(
  errors: Errors,
  values: Values,
  stored: readonly Values[],
  sources: Partial<Record<keyof Errors, readonly (keyof Values)[]>> = {},
): Errors {
  return stored.reduce((kept, state) => errorsOfChanges(kept, values, state, sources), errors);
}
