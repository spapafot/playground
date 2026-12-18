import type { UseMutationResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { useNotifications, useReportError } from '../../../shell/notifications';

/** "Cancel" on a replay, with its success and error messages. */
export function useCancelReplayAction(cancellation: UseMutationResult<void, ApiError, string>): {
  run: (name: string) => void;
  isPending: boolean;
} {
  const { notify } = useNotifications();
  const reportError = useReportError();
  return {
    isPending: cancellation.isPending,
    run: (name) =>
      cancellation.mutate(name, {
        onSuccess: () => notify({ type: 'success', content: `Replay ${name} is being cancelled.` }),
        onError: (error) => reportError(error, `Failed to cancel replay ${name}`),
      }),
  };
}
