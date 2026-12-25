import { useState } from 'react';

import type { StyleSettings } from '../../applications-types';
import { fieldError, type StyleField } from './style-fields';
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
  setValue: (field: StyleField, mode: StyleMode, value: SettingValue) => void;
  /** Only for a value that the user entered: a stored one stays as it is. */
  errorOf: (field: StyleField, mode: StyleMode) => string | undefined;
}

/** The settings of a style with what the user changed in the editor. */
export function useStyleDraft(settings: StyleSettings): StyleDraft {
  const [edits, setEdits] = useState<StyleEdits>({});

  function valueOf(path: string, mode: StyleMode): SettingValue | undefined {
    const key = pathForMode(path, mode);
    return edits[key] ?? readSetting(settings, key);
  }

  function setValue(field: StyleField, mode: StyleMode, value: SettingValue): void {
    const changes = field.paths.map((path) => [pathForMode(path, mode), value]);
    setEdits((current) => ({ ...current, ...Object.fromEntries(changes) }));
  }

  function errorOf(field: StyleField, mode: StyleMode): string | undefined {
    const errors = field.paths.map((path) => {
      const edited = edits[pathForMode(path, mode)];
      return edited === undefined ? undefined : fieldError(field, edited);
    });
    return errors.find((error) => error !== undefined);
  }

  return { edits, valueOf, setValue, errorOf };
}
