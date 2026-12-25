import { changedFields } from '../../utils/changed-fields';

/**
 * The errors of a form without those of fields that still hold their stored value. Another tool
 * can have saved a value that the form would not take, and that must not block the other settings.
 */
export function errorsOfChanges<Name extends string>(
  errors: Partial<Record<Name, string>>,
  opened: Record<Name, unknown>,
  edited: Record<Name, unknown>,
): Partial<Record<Name, string>> {
  const changes = changedFields(opened, edited);
  const names = Object.keys(errors) as Name[];
  return Object.fromEntries(
    names.filter((name) => Object.hasOwn(changes, name)).map((name) => [name, errors[name]]),
  ) as Partial<Record<Name, string>>;
}
