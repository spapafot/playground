import { useNotifications, useReportError } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { useStopDurableExecution } from './durable-executions-api';

interface StopExecutionModalProps {
  functionName: string;
  /** Kept by the caller in its own state, so the modal outlives a refetch of the list. */
  execution: { arn: string; name: string };
  onDismiss: () => void;
}

export function StopExecutionModal({
  functionName,
  execution,
  onDismiss,
}: StopExecutionModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const stop = useStopDurableExecution(functionName);

  function confirm(): void {
    stop.mutate(execution.arn, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `The durable execution ${execution.name} was stopped.`,
        });
        onDismiss();
      },
      onError: (error) =>
        reportError(error, `Failed to stop the durable execution ${execution.name}`),
    });
  }

  return (
    <ConfirmModal
      title="Stop durable execution"
      confirmLabel="Stop"
      loading={stop.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      Stop the durable execution <b>{execution.name}</b>? Its remaining steps and waits don&apos;t
      run. You can&apos;t undo this action.
    </ConfirmModal>
  );
}
