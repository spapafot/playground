import { isDeepStrictEqual } from 'node:util';
import { applyListEdit, changedSinceOpenedError } from './loaded-state.js';

interface MergeEditOptions<Settings extends object> {
  /** Lists whose entries stand for themselves: only the added and removed entries are applied. */
  lists?: readonly (keyof Settings)[];
  /** Fields that make sense only together: a change of one takes the others of its group along. */
  groups?: readonly (readonly (keyof Settings)[])[];
  /** Fields that hold settings of their own: only the changed members of one are applied. */
  nested?: readonly (keyof Settings)[];
}

function isSettings(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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
  { lists = [], groups = [], nested = [] }: MergeEditOptions<Settings> = {},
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
  function mergeField(field: keyof Settings): unknown {
    const [now, before, after] = [current[field], loaded?.[field], edited[field]];
    // The list as sent when nobody else changed it, which also keeps a new order
    if (lists.includes(field) && !isDeepStrictEqual(now, before)) {
      return applyListEdit(
        (now ?? []) as string[],
        (before ?? []) as string[],
        (after ?? []) as string[],
      );
    }
    return nested.includes(field) && isSettings(now) && isSettings(before) && isSettings(after)
      ? mergeEdit(now, after, before)
      : after;
  }
  const merged: Settings = { ...current };
  for (const field of changed) merged[field] = mergeField(field) as Settings[keyof Settings];
  return definedMembers(merged);
}

/** A JSON document as its value, and any other text with single blanks between its words. */
function readText(text: string): unknown {
  const trimmed = text.trim();
  const words = trimmed.replace(/\s+/g, ' ');
  if (!/^[[{]/.test(trimmed)) return words;
  try {
    return JSON.parse(trimmed);
  } catch {
    return words;
  }
}

/** As sent, and without the layout of the texts, which forms change. */
function contentOf(value: unknown): unknown {
  if (value === undefined) return undefined;
  return JSON.parse(
    JSON.stringify(value, (_key, member: unknown) =>
      typeof member === 'string' ? readText(member) : member,
    ),
  );
}

function isSameContent(first: unknown, second: unknown): boolean {
  return isDeepStrictEqual(contentOf(first), contentOf(second));
}

/** A field, or the fields of a group that make sense only together. */
type FieldOrGroup<Settings> = keyof Settings | readonly (keyof Settings)[];

/**
 * Refuses a save when the user changed one of these fields and it changed elsewhere too. For a
 * document, a list or a group that a save replaces as a whole: mergeEdit would take the other
 * change back.
 */
export function assertNotChangedByBoth<Settings extends object>(
  subject: string,
  { current, edited, loaded }: { current: Settings; edited: Settings; loaded?: Settings },
  fields: readonly FieldOrGroup<Settings>[],
): void {
  if (!loaded) return;
  const isInConflict = fields.some((fieldOrGroup) => {
    const group = Array.isArray(fieldOrGroup) ? fieldOrGroup : [fieldOrGroup];
    const [opened, now, wanted] = [loaded, current, edited].map((settings) =>
      // An empty text and a field that is left out both say that there is none
      group.map((field: keyof Settings) => (settings[field] === '' ? null : settings[field])),
    );
    return (
      !isSameContent(opened, wanted) && !isSameContent(opened, now) && !isSameContent(wanted, now)
    );
  });
  if (isInConflict) throw changedSinceOpenedError(subject);
}

/**
 * Refuses an edit of settings that were switched on or off elsewhere meanwhile, such as logging:
 * mergeEdit would switch them back.
 */
export function assertSameSwitch<Settings extends object>(
  subject: string,
  { current, edited, loaded }: { current: Settings; edited: Settings; loaded?: Settings },
  field: keyof Settings,
): void {
  if (!loaded || isDeepStrictEqual(edited[field], loaded[field])) return;
  if (isDeepStrictEqual(edited[field], current[field])) return;
  const [wasOn, isOn] = [loaded[field] !== undefined, current[field] !== undefined];
  if (wasOn !== isOn) throw changedSinceOpenedError(subject);
}
