import type { QueryKey } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { useLoadedState } from '../../../api/use-loaded-state';
import type { Rebased } from './rebase-form';

interface RebasedFormOptions<State, Values> {
  queryKey: QueryKey;
  openedWith: State;
  toValues: (state: State) => Values;
  rebase: (opened: State, edited: Values, stored: State) => Rebased<Values>;
}

export interface RebasedForm<State, Values> {
  /** What the next save is built from. */
  opened: State;
  values: Values;
  change: (changes: Partial<Values>) => void;
  /** Null until a save was refused; then for ChangedAlert. */
  replaced: string[] | null;
  /** After a save that failed: whether it was refused, and the form took over the new state. */
  reloadAfter: (error: ApiError) => boolean;
}

/**
 * The values of an edit form, with useLoadedState behind them: once a save is refused because the
 * resource changed elsewhere, the form holds the user's changes on top of the new state.
 */
export function useRebasedForm<State, Values extends object>({
  queryKey,
  openedWith,
  toValues,
  rebase,
}: RebasedFormOptions<State, Values>): RebasedForm<State, Values> {
  const { state: opened, hasChanged, reloadAfter } = useLoadedState(queryKey, openedWith);
  const [values, setValues] = useState(() => toValues(openedWith));
  const [replaced, setReplaced] = useState<string[]>([]);

  return {
    opened,
    values,
    change: (changes) => setValues((current) => ({ ...current, ...changes })),
    replaced: hasChanged ? replaced : null,
    reloadAfter: (error) =>
      reloadAfter(error, (stored) => {
        setReplaced(rebase(opened, values, stored).replaced);
        setValues((current) => rebase(opened, current, stored).values);
      }),
  };
}
