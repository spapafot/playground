import { isDeepStrictEqual } from 'node:util';
import { applyListEdit, changedSinceOpenedError } from './loaded-state.js';

/**
 * A save of settings that AWS replaces as a whole: a fresh read of them, what the form sends, and
 * the settings that the form was opened with. Other clients of the API send no `loaded`.
 */
export interface Edit<Settings> {
  current: Settings;
  edited: Settings;
  loaded?: Settings;
}

/** A field, or a group of fields that depend on each other. */
type FieldOrGroup<Settings> = keyof Settings | readonly (keyof Settings)[];

/** The number of entries that AWS takes in a list. */
interface ListLimits {
  fewest?: number;
  most?: number;
}

interface MergeRules<Settings extends object> {
  /**
   * Values that are saved as one: a document, or fields that depend on each other, such as a cron
   * expression and its time zone. A save is refused when both sides changed something in one, as
   * the mix of both would be a setting that nobody made. No field belongs to two units.
   */
  units?: readonly FieldOrGroup<Settings>[];
  /** Lists whose entries stand for themselves: only the added and removed entries are applied. */
  lists?: Partial<Record<keyof Settings, ListLimits>>;
  /** Fields that hold independent settings of their own: only its changed members are applied. */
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
 * The list with the entries that the user added and removed. Refused when both sides replaced the
 * same entry, which would leave both new ones, and when AWS takes no list of the merged length.
 */
export function mergeList(
  subject: string,
  { current, edited, loaded }: Edit<readonly string[]>,
  { fewest = 0, most = Infinity }: ListLimits = {},
): string[] {
  // The list as sent when nobody else changed it, which also keeps a new order
  if (!loaded || isDeepStrictEqual(current, loaded)) return [...edited];
  if (isDeepStrictEqual(edited, loaded)) return [...current];
  const merged = applyListEdit(current, loaded, edited);
  const isNew = (entry: string, other: readonly string[]) =>
    !loaded.includes(entry) && !other.includes(entry);
  const isSameEntryReplaced =
    loaded.some((entry) => !current.includes(entry) && !edited.includes(entry)) &&
    edited.some((entry) => isNew(entry, current)) &&
    current.some((entry) => isNew(entry, edited));
  if (isSameEntryReplaced || merged.length < fewest || merged.length > most) {
    throw changedSinceOpenedError(subject);
  }
  return merged;
}

/**
 * The settings to save: what the user changed between `loaded` and `edited`, on top of `current`.
 * A change made elsewhere meanwhile stays, and one that the edit would mix with or take back
 * refuses the save. A field that `edited` leaves out was cleared. Without `loaded`, `edited`
 * replaces the settings.
 */
export function mergeEdit<Settings extends object>(
  subject: string,
  edit: Edit<Settings>,
  { units = [], lists = {}, nested = [] }: MergeRules<Settings> = {},
): Settings {
  const { current, edited, loaded } = edit;
  if (!loaded) return edited;
  assertNotChangedByBoth(subject, edit, units);
  const fields = [...new Set([...Object.keys(loaded), ...Object.keys(edited)])] as Array<
    keyof Settings
  >;
  function mergeField(field: keyof Settings): unknown {
    const [now, before, after] = [current[field], loaded?.[field], edited[field]];
    const limits = lists[field];
    if (limits) {
      const [currentList, loadedList, editedList] = [now, before, after].map(
        (list) => (list ?? []) as string[],
      ) as [string[], string[], string[]];
      return mergeList(
        subject,
        { current: currentList, edited: editedList, loaded: loadedList },
        limits,
      );
    }
    return nested.includes(field) && isSettings(now) && isSettings(before) && isSettings(after)
      ? mergeEdit(subject, { current: now, edited: after, loaded: before })
      : after;
  }
  const merged: Settings = { ...current };
  for (const field of fields) {
    if (isDeepStrictEqual(loaded[field], edited[field])) continue;
    merged[field] = mergeField(field) as Settings[keyof Settings];
  }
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

/**
 * What a setting says, without the layout of its texts and the parts that say that there is none:
 * null, an empty text, list or object, and a member that is left out. Forms write them their way.
 */
function contentOf(value: unknown): unknown {
  if (value === null || value === '') return undefined;
  if (typeof value === 'string') return readText(value);
  if (Array.isArray(value)) return value.length > 0 ? value.map(contentOf) : undefined;
  if (typeof value !== 'object') return value;
  const members = Object.entries(value)
    .map(([name, member]) => [name, contentOf(member)] as const)
    .filter(([, member]) => member !== undefined);
  return members.length > 0 ? Object.fromEntries(members) : undefined;
}

export function isSameContent(first: unknown, second: unknown): boolean {
  return isDeepStrictEqual(contentOf(first), contentOf(second));
}

/**
 * Refuses a save when the user changed something in one of these units and somebody else did too.
 * It goes through when both made the same change.
 */
export function assertNotChangedByBoth<Settings extends object>(
  subject: string,
  { current, edited, loaded }: Edit<Settings>,
  units: readonly FieldOrGroup<Settings>[],
): void {
  if (!loaded) return;
  const isInConflict = units.some((fieldOrGroup) => {
    const group = Array.isArray(fieldOrGroup) ? fieldOrGroup : [fieldOrGroup];
    const [opened, now, wanted] = [loaded, current, edited].map((settings) =>
      group.map((field: keyof Settings) => settings[field]),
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
  { current, edited, loaded }: Edit<Settings>,
  field: keyof Settings,
): void {
  if (!loaded || isDeepStrictEqual(edited[field], loaded[field])) return;
  if (isDeepStrictEqual(edited[field], current[field])) return;
  // Off is a setting that is left out, or null
  const [wasOn, isOn] = [loaded[field] ?? null, current[field] ?? null].map(
    (setting) => setting !== null,
  );
  if (wasOn !== isOn) throw changedSinceOpenedError(subject);
}
