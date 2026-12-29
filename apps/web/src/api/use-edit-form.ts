import type { QueryKey } from '@tanstack/react-query';
import { useState } from 'react';

import {
  type FieldTexts,
  reapplyFields,
  type ReplacedValue,
  replacedValues,
} from '../utils/edited-form';
import type { ApiError } from './client';
import { useLoadedState } from './use-loaded-state';

interface EditForm<State, Values> {
  /** The state that the form was opened with, or the new one after a refused save. */
  state: State;
  /** The values of the fields before the user changed them. A save sends the difference. */
  opened: Values;
  /** Like `opened`, but still the first ones after a refused save. */
  firstOpened: Values;
  values: Values;
  change: (changes: Partial<Values>) => void;
  /** True once a save was refused because the setting was changed elsewhere too. */
  hasChanged: boolean;
  /** After a refused save: the stored values that the next one replaces, for the alert. */
  replaced: ReplacedValue[];
  /**
   * For the onError of the save: answers whether the setting was changed elsewhere. Then the
   * fields that the user left alone show the new state, and the changed ones stay as typed, so a
   * second save goes through and still undoes nothing else.
   */
  reloadAfter: (error: ApiError) => boolean;
  /**
   * For the onSuccess of a save whose form stays open. `saved` are the values that were sent: what
   * the user changed since then stays, as a new change of what is stored now.
   */
  continueAfterSave: (saved: Values) => void;
}

interface EditRules<Values> {
  /** For values with lists or groups of fields: puts the user's changes into the new state. */
  reapply?: (opened: Values, current: Values, reopened: Values) => Values;
  /** What the fields say, so that the alert can name the stored values that a save replaces. */
  describe?: (values: Values) => FieldTexts;
}

/**
 * The values of a form that edits a resource. `queryKey` is the query that `openedWith` came from,
 * read fresh when the form opened, and `toValues` fills the fields.
 */
export function useEditForm<State, Values extends object>(
  queryKey: QueryKey,
  openedWith: State,
  toValues: (state: State) => Values,
  { reapply = reapplyFields, describe = () => ({}) }: EditRules<Values> = {},
): EditForm<State, Values> {
  const { state, hasChanged, reloadAfter, continueAfterSave } = useLoadedState(
    queryKey,
    openedWith,
  );
  const [firstOpened, setFirstOpened] = useState(() => toValues(openedWith));
  const [opened, setOpened] = useState(firstOpened);
  const [values, setValues] = useState(firstOpened);

  function takeOver(newState: State): void {
    const reopened = toValues(newState);
    setOpened(reopened);
    setValues((current) => reapply(opened, current, reopened));
  }

  return {
    state,
    opened,
    firstOpened,
    values,
    change: (changes) => setValues((current) => ({ ...current, ...changes })),
    hasChanged,
    replaced: hasChanged
      ? replacedValues(describe(firstOpened), describe(opened), describe(values))
      : [],
    reloadAfter: (error) => reloadAfter(error, takeOver),
    continueAfterSave: (saved) =>
      continueAfterSave((newState) => {
        const reopened = toValues(newState);
        setFirstOpened(reopened);
        setOpened(reopened);
        setValues((current) => reapply(saved, current, reopened));
      }),
  };
}
