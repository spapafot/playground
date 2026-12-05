import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDeleteCustomModel } from '../customization-queries';

const CONFIRMATION_TEXT = 'delete';

interface DeleteCustomModelModalProps {
  model: { arn: string; name: string };
  onDismiss: () => void;
  onDeleted?: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DeleteCustomModelModal({
  model,
  onDismiss,
  onDeleted,
}: DeleteCustomModelModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteModel = useDeleteCustomModel();

  function confirmDelete(): void {
    deleteModel.mutate(model.arn, {
      onSuccess: () => {
        notify({ type: 'success', content: `Custom model ${model.name} deleted.` });
        onDeleted?.();
      },
      onError: (error) => reportError(error, `Failed to delete custom model ${model.name}`),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete custom model?"
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={deleteModel.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      {`Deleting ${model.name} permanently removes the custom model. Its customization job stays listed. You can't undo this action.`}
    </TypedConfirmationModal>
  );
}
