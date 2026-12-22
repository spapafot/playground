import { useMemo } from 'react';

import { type ApiError, isUnsupported } from '../../../api/client';
import { type NotificationInput, useNotifications } from '../../../shell/notifications';

/**
 * The flashes of one form. They share an ID, so a success after a failed try replaces the
 * failure. Failures read as useReportError's do.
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
      reportSuccess: (content: string, action?: NotificationInput['action']) =>
        notify({ id: formId, type: 'success', content, action }),
    }),
    [formId, notify],
  );
}
