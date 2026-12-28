import type { StyleSettings } from '../../applications-types';

/** The two halves of most settings: "components.pageBackground.lightMode.color". */
export type StyleMode = 'light' | 'dark';

export type SettingValue = string | number | boolean | string[];

/** What the user entered, by the path of the setting. A number stays text until the save. */
export type StyleEdits = Readonly<Record<string, SettingValue>>;

/** In the path of a setting that has a value for each mode. */
const MODE_PLACEHOLDER = '$mode';
const MODE_KEYS: Readonly<Record<StyleMode, string>> = { light: 'lightMode', dark: 'darkMode' };

export function hasModes(path: string): boolean {
  return path.includes(MODE_PLACEHOLDER);
}

export function pathForMode(path: string, mode: StyleMode): string {
  return path.replace(MODE_PLACEHOLDER, MODE_KEYS[mode]);
}

function isSettingValue(value: unknown): value is SettingValue {
  return (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    (Array.isArray(value) && value.every((entry) => typeof entry === 'string'))
  );
}

/** Undefined for a setting that the style does not have. */
export function readSetting(settings: StyleSettings, path: string): SettingValue | undefined {
  let value: unknown = settings;
  for (const key of path.split('.')) {
    if (typeof value !== 'object' || value === null) return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return isSettingValue(value) ? value : undefined;
}

/** The nested document of the API with only the given settings. */
export function toSettingsDocument(values: StyleEdits): StyleSettings {
  const document: StyleSettings = {};
  for (const [path, value] of Object.entries(values)) {
    const keys = path.split('.');
    const lastKey = keys.pop() ?? '';
    let parent: Record<string, unknown> = document;
    for (const key of keys) {
      const child = (parent[key] ?? {}) as Record<string, unknown>;
      parent[key] = child;
      parent = child;
    }
    parent[lastKey] = value;
  }
  return document;
}

/** Cognito stores a color as eight hex digits without "#"; the last two are the opacity. */
const COLOR_PATTERN = /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i;
const OPAQUE = 'ff';

/** Undefined for text that is not a color. */
export function toStoredColor(text: string): string | undefined {
  const [, color, opacity = OPAQUE] = COLOR_PATTERN.exec(text.trim()) ?? [];
  return color ? `${color}${opacity}`.toLowerCase() : undefined;
}

/** "#0972d3" for a field and for CSS, with the opacity only when it is not full. */
export function toCssColor(stored: string): string | undefined {
  const color = toStoredColor(stored);
  if (!color) return undefined;
  return color.endsWith(OPAQUE) ? `#${color.slice(0, -OPAQUE.length)}` : `#${color}`;
}

const HEX_RADIX = 16;
const HEX_COLOR_LENGTH = 6;
const MAX_OPACITY = 255;
export const FULL_OPACITY_PERCENT = 100;

/** The two fields of a color: "0972D3" and 100. Undefined for text that is not a color. */
export function toColorParts(stored: string): { hex: string; opacity: number } | undefined {
  const color = toStoredColor(stored);
  if (!color) return undefined;
  const opacity = Number.parseInt(color.slice(HEX_COLOR_LENGTH), HEX_RADIX) / MAX_OPACITY;
  return {
    hex: color.slice(0, HEX_COLOR_LENGTH).toUpperCase(),
    opacity: Math.round(opacity * FULL_OPACITY_PERCENT),
  };
}

/** The opposite of `toColorParts`. Text with an opacity of its own keeps it. */
export function fromColorParts(hex: string, opacity: number): string | undefined {
  const color = toStoredColor(hex);
  if (!color || hex.trim().replace('#', '').length > HEX_COLOR_LENGTH) return color;
  const alpha = Math.round((opacity / FULL_OPACITY_PERCENT) * MAX_OPACITY).toString(HEX_RADIX);
  return `${color.slice(0, HEX_COLOR_LENGTH)}${alpha.padStart(OPAQUE.length, '0')}`;
}

function isSameValue(one: SettingValue | undefined, other: SettingValue): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}

/** The edits that differ from the style, in the form of the API; undefined without a change. */
export function changedSettings(
  settings: StyleSettings,
  edits: StyleEdits,
): StyleSettings | undefined {
  const changes = Object.entries(edits).filter(
    ([path, value]) => !isSameValue(readSetting(settings, path), value),
  );
  return changes.length > 0 ? toSettingsDocument(Object.fromEntries(changes)) : undefined;
}
