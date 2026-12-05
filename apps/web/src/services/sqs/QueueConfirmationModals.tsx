import { useDeleteQueue, usePurgeQueue } from '../../api/mutations';
import { TypedConfirmationModal } from '../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../shell/notifications';

/** Mount these modals only while they are open. */
interface QueueModalProps {
  queueName: string;
  onDismiss: () => void;
}

export function DeleteQueueModal({
  queueName,
  onDismiss,
  onDeleted,
}: QueueModalProps & { onDeleted: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteQueue = useDeleteQueue();

  function confirmDelete(): void {
    deleteQueue.mutate(queueName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Queue ${queueName} deleted successfully.` });
        onDeleted();
      },
      onError: (error) => reportError(error, 'Failed to delete queue'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete queue"
      confirmationText="confirm"
      fieldLabel={'To confirm deletion, type "confirm" in the field.'}
      confirmLabel="Delete"
      loading={deleteQueue.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Are you sure you want to delete the queue <b>{queueName}</b> permanently? You can't undo this
      action.
    </TypedConfirmationModal>
  );
}

export function PurgeQueueModal({ queueName, onDismiss }: QueueModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const purgeQueue = usePurgeQueue();

  function confirmPurge(): void {
    purgeQueue.mutate(queueName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Queue ${queueName} purged successfully.` });
      },
      onError: (error) => reportError(error, 'Failed to purge queue'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Purge queue"
      confirmationText="purge"
      fieldLabel={'To confirm purging, type "purge" in the field.'}
      confirmLabel="Purge"
      loading={purgeQueue.isPending}
      onConfirm={confirmPurge}
      onDismiss={onDismiss}
    >
      Are you sure you want to purge the queue <b>{queueName}</b>? Deleting all messages in the
      queue can't be undone.
    </TypedConfirmationModal>
  );
}
