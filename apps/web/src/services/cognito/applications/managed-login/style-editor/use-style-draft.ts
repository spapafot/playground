import { useState } from 'react';

import type { StyleSettings } from '../../applications-types';
import {
  type ChoiceField,
  type ChoiceOption,
  fieldError,
  pathsOf,
  type StyleField,
} from './style-fields';
import {
  pathForMode,
  readSetting,
  type SettingValue,
  type StyleEdits,
  type StyleMode,
} from './style-settings';

export interface StyleDraft {
  edits: StyleEdits;
  /** Of an edited setting, or as the style has it; undefined when it has no such setting. */
  valueOf: (path: string, mode: StyleMode) => SettingValue | undefined;
  /** Values by path. A path with a mode gets the value of the given one. */
  change: (values: Readonly<Record<string, SettingValue>>, mode: StyleMode) => void;
  /** Only for a value that the user entered: a stored one stays as it is. */
  errorOf: (field: StyleField, mode: StyleMode) => string | undefined;
}

/** The option that the style has, and its values as text, also those that no option has. */
export function readChoice(
  draft: StyleDraft,
  field: ChoiceField,
  mode: StyleMode,
): { selected: ChoiceOption | undefined; stored: string } {
  const isStored = ([path, value]: [string, SettingValue]) => draft.valueOf(path, mode) === value;
  return {
    selected: field.options.find(({ settings }) => Object.entries(settings).every(isStored)),
    stored: pathsOf(field)
      .map((path) => draft.valueOf(path, mode))
      .filter((value) => value !== undefined)
      .join(', '),
  };
}

/** The settings of a style with what the user changed in the editor. */
export function useStyleDraft(settings: StyleSettings): StyleDraft {
  const [edits, setEdits] = useState<StyleEdits>({});

  function valueOf(path: string, mode: StyleMode): SettingValue | undefined {
    const key = pathForMode(path, mode);
    return edits[key] ?? readSetting(settings, key);
  }

  function change(values: Readonly<Record<string, SettingValue>>, mode: StyleMode): void {
    const changes = Object.entries(values).map(([path, value]) => [pathForMode(path, mode), value]);
    setEdits((current) => ({ ...current, ...Object.fromEntries(changes) }));
  }

  function errorOf(field: StyleField, mode: StyleMode): string | undefined {
    // The first one is what the field shows. A field with its own limits can have changed the others.
    const [path] = pathsOf(field);
    if (path === undefined) return undefined;
    const edited = edits[pathForMode(path, mode)];
    return edited === undefined ? undefined : fieldError(field, edited);
  }

  return { edits, valueOf, change, errorOf };
}
