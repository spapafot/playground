import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { saveFailure } from '../../../../api/use-loaded-state';
import { type FailureMessage, useNotifications } from '../../../../shell/notifications';
import { usePoolSettingMutation } from '../authentication-queries';

interface SettingsSaveOptions {
  poolId: string;
  /** The section page to return to after a save. */
  returnPath: string;
  successMessage: string;
  failureHeader: string;
  /** For a form that takes over a setting that was changed elsewhere, see useLoadedState. */
  onRefused?: (error: ApiError) => void;
}

interface SettingsSave<Value> {
  /** Undefined when the user changed nothing: the form then closes without a request. */
  submit: (value: Value | undefined) => void;
  isSaving: boolean;
  /** Why the last save was refused, for the SettingsForm. */
  failure: FailureMessage | undefined;
  /** The refusal itself, for a form that shows it at a field. */
  error: ApiError | null;
}

/**
 * Saves a form's section, then returns to the section page with a green flash. A refused save
 * stays on the form, with the emulator's message above the buttons.
 */
export function useSettingsSave<Value>(
  save: (poolId: string, value: Value) => Promise<void>,
  { poolId, returnPath, successMessage, failureHeader, onRefused }: SettingsSaveOptions,
): SettingsSave<Value> {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const mutation = usePoolSettingMutation(save);

  function submit(value: Value | undefined): void {
    if (value === undefined) {
      navigate(returnPath);
      return;
    }
    mutation.mutate(
      { poolId, value },
      {
        onSuccess: () => {
          notify({ type: 'success', content: successMessage });
          navigate(returnPath);
        },
        onError: (error) => onRefused?.(error),
      },
    );
  }

  return {
    submit,
    isSaving: mutation.isPending,
    failure: saveFailure(mutation.error, failureHeader),
    error: mutation.error,
  };
}
