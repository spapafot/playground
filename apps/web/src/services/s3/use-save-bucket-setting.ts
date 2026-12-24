import { hashKey, type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { type ApiError, isChangedSinceOpened } from '../../api/client';
import { refreshAfterDelete } from '../../api/remove-queries-once-unused';
import { useNotifications } from '../../shell/notifications';
import { s3QueryKeys } from './s3-queries';

interface ChangeBucketSettingOptions<Input> {
  bucketName: string;
  save: (input: Input) => Promise<unknown>;
  /** The notification after a save, for example "Successfully edited bucket policy." */
  successText: string;
  onSaved: () => void;
  /** Data of something the save removes, dropped instead of fetched again, which would fail. */
  removedQueryKey?: QueryKey;
}

interface SaveBucketSettingOptions<Input> extends Omit<
  ChangeBucketSettingOptions<Input>,
  'onSaved'
> {
  /** The page opened after a save. */
  returnPath: string;
  /**
   * What the form would save as it was opened. A save of the same changes nothing, so it only
   * leaves the page: sending it could undo a change made elsewhere.
   */
  openedInput?: Input;
}

export interface SaveBucketSetting<Input> {
  save: (input: Input) => void;
  isSaving: boolean;
  errorText: string | undefined;
  /** Hides the error of the last save, for a form whose input changed since. */
  clearError: () => void;
}

/** Changes one bucket setting and refreshes what is shown of the bucket. */
export function useChangeBucketSetting<Input>({
  bucketName,
  save,
  successText,
  onSaved,
  removedQueryKey,
}: ChangeBucketSettingOptions<Input>): SaveBucketSetting<Input> {
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const mutation = useMutation<unknown, ApiError, Input>({
    mutationFn: save,
    onSuccess: async () => {
      const bucketKey = s3QueryKeys.bucket(bucketName);
      // Waiting for the refetch keeps the tab from showing the old value for a moment
      if (removedQueryKey) await refreshAfterDelete(queryClient, removedQueryKey, [bucketKey]);
      else await queryClient.invalidateQueries({ queryKey: bucketKey });
      notify({ type: 'success', content: successText });
      onSaved();
    },
  });
  return {
    save: mutation.mutate,
    isSaving: mutation.isPending,
    // The form then shows an alert about the change
    errorText: isChangedSinceOpened(mutation.error) ? undefined : mutation.error?.message,
    clearError: mutation.reset,
  };
}

/** By content, so an input that a form rebuilt without a change counts as the same. */
function isSameInput(first: unknown, second: unknown): boolean {
  return hashKey([first]) === hashKey([second]);
}

/** Saves an edit page's setting and returns to the tab it belongs to. */
export function useSaveBucketSetting<Input>({
  returnPath,
  openedInput,
  ...options
}: SaveBucketSettingOptions<Input>): SaveBucketSetting<Input> {
  const navigate = useNavigate();
  const setting = useChangeBucketSetting<Input>({
    ...options,
    onSaved: () => navigate(returnPath),
  });
  return {
    ...setting,
    save: (input) => {
      if (openedInput !== undefined && isSameInput(input, openedInput)) navigate(returnPath);
      else setting.save(input);
    },
  };
}

interface SaveLoadedSettingOptions<Input, State> extends Omit<
  SaveBucketSettingOptions<Input>,
  'save'
> {
  /** The setting as the page was opened with it, null when there was none. */
  openedWith: State;
  /** Reads the setting again; undefined when that failed. */
  reload: () => Promise<State | undefined>;
  /** The API compares loaded with the stored setting and refuses a save from an older state. */
  save: (input: Input, loaded: State) => Promise<unknown>;
}

export interface SaveLoadedSetting<Input, State> extends SaveBucketSetting<Input> {
  /** The setting as the page last read it. */
  loaded: State;
  /** True once a save was refused because the setting was changed elsewhere. */
  hasChanged: boolean;
}

/**
 * The same for a setting that S3 replaces as a whole. A save that would undo a change made
 * elsewhere is refused. The form keeps what was entered, and the next save goes through.
 */
export function useSaveLoadedSetting<Input, State>({
  openedWith,
  openedInput,
  reload,
  save,
  ...options
}: SaveLoadedSettingOptions<Input, State>): SaveLoadedSetting<Input, State> {
  const [loaded, setLoaded] = useState(openedWith);
  const [hasChanged, setHasChanged] = useState(false);

  async function saveUnlessChanged(input: Input): Promise<void> {
    try {
      await save(input, loaded);
    } catch (error) {
      if (isChangedSinceOpened(error)) {
        const newState = await reload();
        if (newState !== undefined) setLoaded(newState);
        setHasChanged(true);
      }
      throw error;
    }
  }

  const setting = useSaveBucketSetting<Input>({
    ...options,
    save: saveUnlessChanged,
    openedInput: hasChanged ? undefined : openedInput,
  });
  return { ...setting, loaded, hasChanged };
}
