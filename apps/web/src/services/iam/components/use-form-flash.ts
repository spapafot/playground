import { useMemo } from 'react';

import { type ApiError, isUnsupported } from '../../../api/client';
import { useNotifications } from '../../../shell/notifications';

/**
 * Flashes of one form that share an id, so a success after a failed try replaces the earlier
 * failure instead of standing next to it. Failures read as useReportError's do.
 */
export function useFormFlash(formId: string) {
  const { notify } = useNotifications();
  return useMemo(
    () => ({
      reportFailure: (error: ApiError, failureHeader: string) => {
        const unsupported = isUnsupported(error);
        notify({
          id: formId,
          type: unsupported ? 'info' : 'error',
          header: unsupported ? 'Not supported by the emulator' : failureHeader,
          content: error.message,
        });
      },
      reportSuccess: (content: string) => notify({ id: formId, type: 'success', content }),
    }),
    [formId, notify],
  );
}
