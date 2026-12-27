import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDeletePolicy } from '../safeguards-queries';

const CONFIRMATION_TEXT = 'delete';

interface DeletePolicyModalProps {
  policy: { id: string; name: string };
  onDismiss: () => void;
  onDeleted: () => void;
}

/**
 * Built without a capture. Deletes with force; the emulator refuses a policy that a guardrail
 * uses, and the flash bar shows its message.
 */
export function DeletePolicyModal({ policy, onDismiss, onDeleted }: DeletePolicyModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deletePolicy = useDeletePolicy();

  function confirmDelete(): void {
    deletePolicy.mutate(policy.id, {
      onSuccess: () => {
        notify({ type: 'success', content: `Policy ${policy.name} deleted.` });
        onDeleted();
      },
      onError: (error) => reportError(error, 'Failed to delete policy'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete policy?"
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={deletePolicy.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      {`Deleting ${policy.name} also deletes its versions, build workflows and tests. A policy that a guardrail uses cannot be deleted. You can't undo this action.`}
    </TypedConfirmationModal>
  );
}
