import { isDeepStrictEqual } from 'node:util';
import { applyListEdit } from './loaded-state.js';

interface MergeEditOptions<Settings extends object> {
  /** Lists whose entries stand for themselves: only the added and removed entries are applied. */
  lists?: readonly (keyof Settings)[];
  /** Fields that make sense only together: a change of one takes the others of its group along. */
  groups?: readonly (readonly (keyof Settings)[])[];
}

/** Without the members that are undefined, which count as left out. */
function definedMembers<Settings extends object>(settings: Settings): Settings {
  return Object.fromEntries(
    Object.entries(settings).filter(([, value]) => value !== undefined),
  ) as Settings;
}

/**
 * The settings to save when AWS replaces them as a whole and a form sends all of them: what the
 * user changed between `loaded`, the settings that the form was opened with, and `edited`, on top
 * of `current`, a fresh read. A change made elsewhere meanwhile stays. A field that `edited`
 * leaves out was cleared. Without `loaded`, for other clients of the API, `edited` replaces them.
 */
export function mergeEdit<Settings extends object>(
  current: Settings,
  edited: Settings,
  loaded: Settings | undefined,
  { lists = [], groups = [] }: MergeEditOptions<Settings> = {},
): Settings {
  if (!loaded) return edited;
  const fields = [...new Set([...Object.keys(loaded), ...Object.keys(edited)])] as Array<
    keyof Settings
  >;
  const changed = new Set(
    fields.filter((field) => !isDeepStrictEqual(loaded[field], edited[field])),
  );
  for (const group of groups) {
    if (group.some((field) => changed.has(field))) group.forEach((field) => changed.add(field));
  }
  const merged: Settings = { ...current };
  for (const field of changed) {
    merged[field] = lists.includes(field)
      ? (applyListEdit(
          (current[field] ?? []) as string[],
          (loaded[field] ?? []) as string[],
          (edited[field] ?? []) as string[],
        ) as Settings[keyof Settings])
      : edited[field];
  }
  return definedMembers(merged);
}
