import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDeletePolicy } from '../safeguards-queries';

const CONFIRMATION_TEXT = 'delete';

interface DeletePolicyModalProps {
  policy: { id: string; name: string };
  onDismiss: () => void;
  onDeleted: () => void;
}

/** The API refuses a policy that a guardrail uses, and the flash bar shows which ones those are. */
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
      title="Delete the entire policy"
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm this action, type "${CONFIRMATION_TEXT}".`}
      confirmLabel="Delete"
      loading={deletePolicy.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <span>
          Permanently delete <b>{policy.name}</b>? You can&apos;t undo this action.
        </span>
        <Alert
          type="warning"
          header="Deleting the policy will also delete the associated resources:"
        >
          <ul>
            <li>All test cases will be deleted.</li>
            <li>All saved versions will be deleted.</li>
          </ul>
        </Alert>
        <Alert type="info">
          You&apos;ll need to edit any associated Guardrails that are pointing to the policy.
        </Alert>
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
