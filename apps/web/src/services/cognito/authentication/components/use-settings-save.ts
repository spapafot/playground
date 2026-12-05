import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { usePoolSettingMutation } from '../authentication-queries';

interface SettingsSaveOptions {
  poolId: string;
  /** The section page to return to after a save. */
  returnPath: string;
  successMessage: string;
  failureHeader: string;
}

/**
 * Saves a form's section, then returns to the section page with a green flash. A failure stays
 * on the form and shows the emulator's message in a red flash.
 */
export function useSettingsSave<Value>(
  save: (poolId: string, value: Value) => Promise<void>,
  { poolId, returnPath, successMessage, failureHeader }: SettingsSaveOptions,
): { submit: (value: Value) => void; isSaving: boolean } {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const mutation = usePoolSettingMutation(save);

  function submit(value: Value): void {
    mutation.mutate(
      { poolId, value },
      {
        onSuccess: () => {
          notify({ type: 'success', content: successMessage });
          navigate(returnPath);
        },
        onError: (error) => reportError(error, failureHeader),
      },
    );
  }

  return { submit, isSaving: mutation.isPending };
}
