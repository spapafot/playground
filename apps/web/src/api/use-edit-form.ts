import type { QueryKey } from '@tanstack/react-query';
import { useState } from 'react';

import { reapplyFields } from '../utils/edited-form';
import type { ApiError } from './client';
import { useLoadedState } from './use-loaded-state';

interface EditForm<State, Values> {
  /** The state that the form was opened with, or the new one after a refused save. */
  state: State;
  /** The values of the fields before the user changed them. A save sends the difference. */
  opened: Values;
  values: Values;
  change: (changes: Partial<Values>) => void;
  /** True once a save was refused because the setting was changed elsewhere too. */
  hasChanged: boolean;
  /**
   * For the onError of the save: answers whether the setting was changed elsewhere. Then the
   * fields that the user left alone show the new state, and the changed ones stay as typed, so a
   * second save goes through and still undoes nothing else.
   */
  reloadAfter: (error: ApiError) => boolean;
}

/**
 * The values of a form that edits a resource. `queryKey` is the query that `openedWith` came from,
 * read fresh when the form opened, and `toValues` fills the fields. `reapply` is for values with
 * lists or groups of fields: it puts the user's changes into the new state.
 */
export function useEditForm<State, Values extends object>(
  queryKey: QueryKey,
  openedWith: State,
  toValues: (state: State) => Values,
  reapply: (opened: Values, current: Values, reopened: Values) => Values = reapplyFields,
): EditForm<State, Values> {
  const { state, hasChanged, reloadAfter } = useLoadedState(queryKey, openedWith);
  const [opened, setOpened] = useState(() => toValues(openedWith));
  const [values, setValues] = useState(opened);

  function takeOver(newState: State): void {
    const reopened = toValues(newState);
    setOpened(reopened);
    setValues((current) => reapply(opened, current, reopened));
  }

  return {
    state,
    opened,
    values,
    change: (changes) => setValues((current) => ({ ...current, ...changes })),
    hasChanged,
    reloadAfter: (error) => reloadAfter(error, takeOver),
  };
}
