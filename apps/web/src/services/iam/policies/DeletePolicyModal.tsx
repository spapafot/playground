import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeletePolicy } from '../iam-queries';
import type { PolicySummary } from '../iam-types';

interface DeletePolicyModalProps {
  policy: Pick<PolicySummary, 'policyName' | 'arn'>;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture, from console conventions. Mount it only while it is open. */
export function DeletePolicyModal({ policy, onDismiss, onDeleted }: DeletePolicyModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deletePolicy = useDeletePolicy();

  function confirmDelete(): void {
    deletePolicy.mutate(policy.arn, {
      onSuccess: () => {
        notify({ type: 'success', content: `Policy ${policy.policyName} deleted.` });
        onDeleted();
      },
      onError: (error) => reportError(error, 'Failed to delete policy'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete ${policy.policyName}?`}
      confirmationText={policy.policyName}
      fieldLabel="To confirm deletion, enter the policy name in the text input field."
      confirmLabel="Delete"
      loading={deletePolicy.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Delete <b>{policy.policyName}</b> permanently? It is detached from every user, user group and
      role it is attached to, and all its versions are deleted. This action cannot be undone.
    </TypedConfirmationModal>
  );
}
