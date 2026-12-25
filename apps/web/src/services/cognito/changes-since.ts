import { changedFields } from '../../utils/changed-fields';

/** changedFields, or undefined when the user changed nothing, so there is nothing to save. */
export function changesSince<Fields extends object>(
  loaded: Fields,
  edited: Fields,
): Partial<Fields> | undefined {
  const changes = changedFields(loaded, edited);
  return Object.keys(changes).length > 0 ? changes : undefined;
}
