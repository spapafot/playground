import { changedFields } from '../../utils/changed-fields';

/**
 * The errors of an edit form that the user caused. Other tools can store what the rules of a form
 * do not allow, such as a function URI with a stage variable. The form keeps such a setting, so it
 * must not stop the save of another one. `fields` names the typed value of an error that does not
 * have the name of its value.
 */
export function errorsOfEdits<Values extends object, Errors extends object>(
  validate: (values: Values) => Errors,
  opened: Values,
  values: Values,
  fields: Partial<Record<keyof Errors, keyof Values>> = {},
): Errors {
  const errors = validate(values);
  const newErrors = changedFields(validate(opened), errors);
  const edited = changedFields(opened, values);
  const isCaused = (name: string) =>
    name in newErrors || (fields[name as keyof Errors] ?? name) in edited;
  return Object.fromEntries(
    Object.entries(errors).map(([name, error]) => {
      if (isCaused(name)) return [name, error];
      return [name, Array.isArray(error) ? [] : undefined];
    }),
  ) as Errors;
}
