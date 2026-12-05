import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDeleteGuardrail } from '../safeguards-queries';

const CONFIRMATION_TEXT = 'delete';

interface DeleteGuardrailModalProps {
  guardrail: { id: string; name: string };
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture. Deletes the guardrail with every version. */
export function DeleteGuardrailModal({
  guardrail,
  onDismiss,
  onDeleted,
}: DeleteGuardrailModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteGuardrail = useDeleteGuardrail();

  function confirmDelete(): void {
    deleteGuardrail.mutate(guardrail.id, {
      onSuccess: () => {
        notify({ type: 'success', content: `Guardrail ${guardrail.name} deleted.` });
        onDeleted();
      },
      onError: (error) => reportError(error, 'Failed to delete guardrail'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete guardrail?"
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={deleteGuardrail.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      {`Deleting ${guardrail.name} also deletes its working draft and every version. Applications that use it can no longer call it. You can't undo this action.`}
    </TypedConfirmationModal>
  );
}
