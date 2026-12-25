import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';

type Path = readonly PropertyKey[];

/**
 * The entry of `opened` that `entry` came from: the one with its ID, or else the same one, or
 * else the one at its place.
 */
function openedEntry(entry: unknown, opened: readonly unknown[], index: number): unknown {
  const id = (entry as { id?: unknown } | null | undefined)?.id;
  if (id === undefined) {
    return opened.some((candidate) => isDeepStrictEqual(candidate, entry)) ? entry : opened[index];
  }
  return opened.find((candidate) => (candidate as { id?: unknown } | null)?.id === id);
}

/** Whether the value at `path` is the one that the form was opened with. */
function isStoredValue(edited: unknown, opened: unknown, path: Path): boolean {
  const [step, ...rest] = path;
  if (step === undefined) return isDeepStrictEqual(edited, opened);
  if (typeof edited !== 'object' || edited === null) return false;
  if (typeof opened !== 'object' || opened === null) return false;
  if (Array.isArray(edited)) {
    if (!Array.isArray(opened)) return false;
    const entry: unknown = edited[Number(step)];
    return isStoredValue(entry, openedEntry(entry, opened, Number(step)), rest);
  }
  return isStoredValue(
    (edited as Record<PropertyKey, unknown>)[step],
    (opened as Record<PropertyKey, unknown>)[step],
    rest,
  );
}

/**
 * The body of a save: the settings of a form, checked with `fields`, and `loaded`, the settings
 * that the form was opened with. A value that `fields` refuses passes when it is the same in
 * `loaded`. The resource has it already, for example a target that was made without its role, so
 * it must not block the change of another setting.
 */
export function editBody<Fields extends z.ZodRawShape, Loaded extends z.ZodType>(
  fields: Fields,
  loaded: Loaded,
) {
  return z.looseObject({ loaded: loaded.optional() }).transform((body, context) => {
    const { loaded: opened, ...edited } = body as Record<string, unknown> & {
      loaded?: z.output<Loaded>;
    };
    const settings: Record<string, unknown> = {};
    for (const [field, schema] of Object.entries(fields)) {
      const result = z.safeParse(schema, edited[field]);
      const value = result.success ? result.data : edited[field];
      if (value !== undefined) settings[field] = value;
      for (const issue of result.error?.issues ?? []) {
        const path = [field, ...issue.path];
        if (opened !== undefined && isStoredValue(edited, opened, path)) continue;
        context.addIssue({ code: 'custom', path, message: issue.message });
      }
    }
    return { ...settings, loaded: opened } as z.output<z.ZodObject<Fields>> & {
      loaded?: z.output<Loaded>;
    };
  });
}
