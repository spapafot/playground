import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useState } from 'react';

import { dialogFailure } from '../components/dialog-failure';
import type { FailureMessage } from '../shell/notifications';
import { type ApiError, isChangedSinceOpened } from './client';

export interface LoadedState<State> {
  /** What a save is built from, and what it tells the API it was built from. */
  state: State;
  /** True once the setting was changed elsewhere and `state` is the new one. */
  hasChanged: boolean;
  /**
   * After a save that failed: takes the new state when the setting was changed elsewhere, and
   * answers whether it was. The save has to have refreshed the query by then.
   */
  reloadAfter: (error: ApiError, onReload?: (newState: State) => void) => boolean;
  /**
   * After a save whose form stays open: takes the stored state as the one that the form starts
   * from. The save has to have refreshed the query by then. When that failed, all stays as it is.
   */
  continueAfterSave: (onReload?: (newState: State) => void) => void;
}

/**
 * Why the save of a dialog failed. Nothing after a change elsewhere: the dialog then shows a
 * ChangedElsewhereAlert.
 */
export function saveFailure(error: ApiError | null, header: string): FailureMessage | undefined {
  return isChangedSinceOpened(error) ? undefined : dialogFailure(error, header);
}

/**
 * For a setting that AWS replaces as a whole, such as a policy. The form holds on to the state it
 * was opened with, and the API refuses a save that was built from an old one. The form can then
 * offer to save over the new state. The typed values live elsewhere and stay.
 */
export function useLoadedState<State>(queryKey: QueryKey, openedWith: State): LoadedState<State> {
  const queryClient = useQueryClient();
  const [state, setState] = useState(openedWith);
  const [hasChanged, setHasChanged] = useState(false);

  return {
    state,
    hasChanged,
    reloadAfter: (error, onReload) => {
      if (!isChangedSinceOpened(error)) return false;
      const newState = queryClient.getQueryData<State>(queryKey);
      if (newState !== undefined) {
        setState(newState);
        onReload?.(newState);
      }
      setHasChanged(true);
      return true;
    },
    continueAfterSave: (onReload) => {
      const newState = queryClient.getQueryData<State>(queryKey);
      if (newState === undefined || queryClient.getQueryState(queryKey)?.isInvalidated) return;
      setState(newState);
      setHasChanged(false);
      onReload?.(newState);
    },
  };
}
