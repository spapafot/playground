import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../api/client';
import { dialogFailure } from '../../components/dialog-failure';
import type { FailureMessage } from '../../shell/notifications';

const CHANGED_ERROR_CODE = 'ChangedSinceLoadedException';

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
}

/**
 * Why the save of a dialog failed. Nothing after a change elsewhere: the dialog then shows a
 * ChangedElsewhereAlert.
 */
export function saveFailure(error: ApiError | null, header: string): FailureMessage | undefined {
  return error?.code === CHANGED_ERROR_CODE ? undefined : dialogFailure(error, header);
}

/**
 * ECR replaces a whole setting at once, so a dialog holds on to the state it was opened with. The
 * API refuses a save that was built from an old one. The typed values live elsewhere and stay.
 */
export function useLoadedState<State>(queryKey: QueryKey, openedWith: State): LoadedState<State> {
  const queryClient = useQueryClient();
  const [state, setState] = useState(openedWith);
  const [hasChanged, setHasChanged] = useState(false);

  return {
    state,
    hasChanged,
    reloadAfter: (error, onReload) => {
      if (error.code !== CHANGED_ERROR_CODE) return false;
      const newState = queryClient.getQueryData<State>(queryKey);
      if (newState !== undefined) {
        setState(newState);
        onReload?.(newState);
      }
      setHasChanged(true);
      return true;
    },
  };
}
