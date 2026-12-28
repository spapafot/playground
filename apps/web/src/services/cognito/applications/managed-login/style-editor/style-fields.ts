import { type SettingValue, toStoredColor } from './style-settings';

export interface ColorField {
  kind: 'color';
  label: string;
  /** More than one when the field sets the same color in several places. */
  paths: readonly string[];
}

export interface NumberField {
  kind: 'number';
  label: string;
  /** More than one when the field sets the same size in several places. */
  paths: readonly string[];
  max: number;
}

export interface SwitchesField {
  kind: 'switches';
  /** Above the checkboxes. */
  label?: string;
  switches: readonly { label: string; path: string }[];
}

/** Checkboxes for the entries of a setting that is a list. */
export interface ListField {
  kind: 'list';
  label: string;
  path: string;
  options: readonly { label: string; value: string }[];
}

export interface ChoiceOption {
  label: string;
  /** What the style has when this option is chosen, by path. */
  settings: Readonly<Record<string, SettingValue>>;
}

export interface ChoiceField {
  kind: 'choice';
  label: string;
  options: readonly ChoiceOption[];
}

/** An image is saved at once, apart from the settings. */
export interface ImageField {
  kind: 'image';
  label: string;
  category: string;
  /** The switch of the image: without it the style has no use for one. */
  shownWhen?: string;
}

export type StyleField =
  ColorField | NumberField | SwitchesField | ListField | ChoiceField | ImageField;

/** Fields with a title of their own, such as one state of a button. */
export interface FieldSet {
  title?: string;
  fields: readonly StyleField[];
}

export interface FieldGroup {
  title: string;
  /** For a group with one field that has the title as its label. */
  hidesTitle?: boolean;
  /** The switch without which the style has no use for the fields. */
  shownWhen?: string;
  /** Groups with a variant stand behind one row of buttons, which shows one at a time. */
  variant?: string;
  sets: readonly FieldSet[];
}

/** The parts of the pages that the preview can show on their own. */
export type PreviewElement =
  | 'buttons'
  | 'divider'
  | 'favicon'
  | 'focus'
  | 'form'
  | 'statuses'
  | 'options'
  | 'input'
  | 'links'
  | 'pageText'
  | 'fieldText'
  | 'header'
  | 'footer';

export interface StyleSection {
  id: string;
  title: string;
  /** Above the fields, where the console names some sections in another way than on the card. */
  settingsTitle?: string;
  /** Under the title in the settings menu. */
  description: string;
  groups: readonly FieldGroup[];
  /** Left out for a section that the sign-in page shows best. */
  elements?: readonly PreviewElement[];
}

const MAX_BORDER_RADIUS = 16;
/** The console lets larger boxes have rounder corners than buttons. */
const MAX_BOX_BORDER_RADIUS = 40;

export function color(label: string, ...paths: string[]): ColorField {
  return { kind: 'color', label, paths };
}

export function toggle(label: string, path: string): SwitchesField {
  return { kind: 'switches', switches: [{ label, path }] };
}

export function borderRadius(...paths: string[]): NumberField {
  return { kind: 'number', label: 'Border radius', paths, max: MAX_BORDER_RADIUS };
}

export function boxBorderRadius(...paths: string[]): NumberField {
  return { ...borderRadius(...paths), max: MAX_BOX_BORDER_RADIUS };
}

export function choice(
  label: string,
  path: string,
  options: readonly { label: string; value: SettingValue }[],
): ChoiceField {
  return {
    kind: 'choice',
    label,
    options: options.map((option) => ({
      label: option.label,
      settings: { [path]: option.value },
    })),
  };
}

/** A group whose fields need no titles between them. */
export function group(title: string, ...fields: StyleField[]): FieldGroup {
  return { title, sets: [{ fields }] };
}

/** The settings that a field changes. */
export function pathsOf(field: StyleField): readonly string[] {
  switch (field.kind) {
    case 'color':
    case 'number':
      return field.paths;
    case 'switches':
      return field.switches.map(({ path }) => path);
    case 'list':
      return [field.path];
    case 'choice':
      return [...new Set(field.options.flatMap(({ settings }) => Object.keys(settings)))];
    case 'image':
      return [];
  }
}

export function fieldsOf(section: StyleSection): StyleField[] {
  return section.groups.flatMap(({ sets }) => sets.flatMap(({ fields }) => fields));
}

/** Why Cognito's pages could not show an entered value; the API does not check it. */
export function fieldError(field: StyleField, value: SettingValue): string | undefined {
  if (field.kind === 'color') {
    return toStoredColor(String(value)) ? undefined : 'Enter six hex digits, such as 0972d3.';
  }
  if (field.kind === 'number') {
    const isInRange = typeof value === 'number' && value <= field.max;
    return isInRange ? undefined : `Enter a whole number from 0 to ${field.max}.`;
  }
  return undefined;
}
