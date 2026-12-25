import { useState } from 'react';

import { type ApiError, isChangedSinceOpened } from '../../../api/client';

/** What a save sends: the new settings, and the ones that the form was built from. */
export type WithLoaded<Input, Value> = Input & { loaded: Value };

export interface LoadedValue<Value> {
  /** What a save tells the API it was built from. */
  loaded: Value;
  /** True once a save was refused because the setting was changed elsewhere. */
  hasChanged: boolean;
  /** For the onError of the save. */
  noteRefusal: (error: ApiError) => void;
}

/**
 * For a setting that S3 replaces as a whole. The API refuses a save that was built from an old
 * state, so a change made elsewhere is not undone unseen. `current` is the setting as the page
 * shows it, which useInvalidatingMutation reads again after such a refusal: the next save is then
 * built from it and goes through. What was typed lives elsewhere and stays.
 */
export function useLoadedValue<Value>(current: Value): LoadedValue<Value> {
  const [opened] = useState(current);
  const [hasChanged, setHasChanged] = useState(false);
  return {
    loaded: hasChanged ? current : opened,
    hasChanged,
    noteRefusal: (error) => {
      if (isChangedSinceOpened(error)) setHasChanged(true);
    },
  };
}
