import { useNotifications, useReportError } from '../../../../shell/notifications';
import { DeleteConfirmationModal } from '../../components/DeleteConfirmationModal';
import { useDeleteIdentityProvider } from '../providers-queries';

/** Built without a capture: a plain confirmation, as the console uses for app client deletes. */
export function DeleteIdentityProviderModal({
  poolId,
  providerName,
  onDismiss,
  onDeleted,
}: {
  poolId: string;
  providerName: string;
  onDismiss: () => void;
  onDeleted: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteProvider = useDeleteIdentityProvider(poolId);

  function confirmDelete(): void {
    deleteProvider.mutate(providerName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Identity provider ${providerName} deleted.` });
        onDeleted();
      },
      onError: (error) => reportError(error, `Failed to delete identity provider ${providerName}`),
      onSettled: onDismiss,
    });
  }

  return (
    <DeleteConfirmationModal
      title={`Delete identity provider ${providerName}?`}
      loading={deleteProvider.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Delete <b>{providerName}</b>? Users can no longer sign in through it. This action cannot be
      undone.
    </DeleteConfirmationModal>
  );
}
