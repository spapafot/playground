import { useMemo } from 'react';

import { describeFailure, type NotificationInput, useNotifications } from './notifications';

type SuccessFlash = Omit<NotificationInput, 'id' | 'type'>;

/**
 * The flashes of one form. They share an ID, so a success after a failed try replaces the failure
 * instead of standing next to it. Failures read as useReportError's do.
 */
export function useFormFlash(formId: string) {
  const { notify } = useNotifications();
  return useMemo(
    () => ({
      reportFailure: (error: Pick<Error, 'message'>, failureHeader: string) =>
        notify({ ...describeFailure(error, failureHeader), id: formId }),
      reportSuccess: (flash: string | SuccessFlash) =>
        notify({
          ...(typeof flash === 'string' ? { content: flash } : flash),
          id: formId,
          type: 'success',
        }),
    }),
    [formId, notify],
  );
}
