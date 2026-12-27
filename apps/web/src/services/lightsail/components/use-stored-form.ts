import { useState } from 'react';

import { type ApiError, isChangedSinceOpened } from '../../../api/client';
import { changedFields, isSameValue } from '../../../utils/changed-fields';
import { reapplyFields } from '../../../utils/edited-form';

interface StoredForm<Values> {
  /** The stored values that the edit started from. A save sends the difference. */
  opened: Values;
  values: Values;
  change: (changes: Partial<Values>) => void;
  /** Drops what the user changed, and with it the conflict that it had. */
  reset: () => void;
  /** Only the fields that the user changed. */
  changes: Partial<Values>;
  isChanged: boolean;
  /** For the onSuccess of a save, with the values that it sent. */
  markSaved: (saved: Values) => void;
  /** True once a save was refused because the setting was changed elsewhere too. */
  hasConflict: boolean;
  /**
   * For the onError of a save: answers whether the setting was changed elsewhere. Then the form
   * takes the new stored values and keeps what the user changed, so a second save goes through.
   */
  reloadAfter: (error: ApiError) => boolean;
}

/**
 * The values of a form that is part of a tab, so it stays open while its resource is read again.
 * Without an edit it shows the stored values. An edit holds on to the stored values that it
 * started from, so that a save does not mistake a change made elsewhere for one of the user's.
 * `reapply` is for values with groups of fields: it puts the user's changes into new ones.
 */
export function useStoredForm<Values extends object>(
  stored: Values,
  reapply: (opened: Values, current: Values, reopened: Values) => Values = reapplyFields,
): StoredForm<Values> {
  const [opened, setOpened] = useState(stored);
  const [values, setValues] = useState(stored);
  const [hasConflict, setHasConflict] = useState(false);
  const isChanged = !isSameValue(opened, values);

  if ((!isChanged || hasConflict) && !isSameValue(stored, opened)) {
    setOpened(stored);
    setValues(reapply(opened, values, stored));
  }

  return {
    opened,
    values,
    change: (changes) => setValues((current) => ({ ...current, ...changes })),
    reset: () => {
      setValues(opened);
      setHasConflict(false);
    },
    changes: changedFields(opened, values),
    isChanged,
    markSaved: (saved) => {
      setOpened(saved);
      setHasConflict(false);
    },
    hasConflict,
    reloadAfter: (error) => {
      if (!isChangedSinceOpened(error)) return false;
      setHasConflict(true);
      return true;
    },
  };
}
