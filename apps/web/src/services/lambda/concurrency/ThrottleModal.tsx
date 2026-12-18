import Alert from '@cloudscape-design/components/alert';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { useSetReservedConcurrency } from './concurrency-api';

const THROTTLED = 0;

interface ThrottleModalProps {
  functionName: string;
  onDismiss: () => void;
}

/** The header's "Throttle" button: reserved concurrency 0 stops every invocation. */
export function ThrottleModal({ functionName, onDismiss }: ThrottleModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setReserved = useSetReservedConcurrency(functionName);

  function throttle(): void {
    setReserved.mutate(THROTTLED, {
      onSuccess: () =>
        notify({
          type: 'success',
          content: `The function ${functionName} is throttled. To run it again, edit its concurrency.`,
        }),
      onError: (error) => reportError(error, `Failed to throttle the function ${functionName}`),
      onSettled: onDismiss,
    });
  }

  return (
    <ConfirmModal
      title="Throttle your function"
      confirmLabel="Confirm"
      loading={setReserved.isPending}
      onConfirm={throttle}
      onDismiss={onDismiss}
    >
      <Alert type="warning">
        This sets the reserved concurrency of {functionName} to 0, which stops all future
        invocations. Use it in an emergency, and change the setting under Configuration, Concurrency
        and recursion detection, to run the function again.
      </Alert>
    </ConfirmModal>
  );
}
