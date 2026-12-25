import { useMemo } from 'react';

import type { ApiError } from '../../../api/client';
import { describeFailure, useNotifications } from '../../../shell/notifications';

/**
 * Flashes of one form that share an id, so a success after a failed try replaces the earlier
 * failure instead of standing next to it.
 */
export function useFormFlash(formId: string) {
  const { notify } = useNotifications();
  return useMemo(
    () => ({
      reportFailure: (error: ApiError, failureHeader: string) =>
        notify({ id: formId, ...describeFailure(error, failureHeader) }),
      reportSuccess: (content: string) => notify({ id: formId, type: 'success', content }),
    }),
    [formId, notify],
  );
}
