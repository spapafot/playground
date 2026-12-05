import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteTopic } from '../sns-queries';
import type { TopicSummary } from '../sns-types';

const CONFIRMATION_TEXT = 'delete me';

interface DeleteTopicModalProps {
  topic: Pick<TopicSummary, 'name' | 'arn'>;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture, from console conventions. Mount it only while it is open. */
export function DeleteTopicModal({ topic, onDismiss, onDeleted }: DeleteTopicModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteTopic = useDeleteTopic();

  function confirmDelete(): void {
    deleteTopic.mutate(topic.arn, {
      onSuccess: () => {
        notify({ type: 'success', content: `Topic ${topic.name} deleted successfully.` });
        onDeleted();
      },
      onError: (error) => reportError(error, 'Failed to delete topic'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete topic?"
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm this deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={deleteTopic.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Are you sure you want to delete the topic <b>{topic.name}</b>? Its subscriptions are deleted
      with it. You can't undo this action.
    </TypedConfirmationModal>
  );
}
