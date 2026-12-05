import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDeleteAppClient } from '../applications-queries';
import type { AppClientSummary } from '../applications-types';

interface DeleteAppClientModalProps {
  poolId: string;
  appClient: AppClientSummary;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture. Mount it while open. */
export function DeleteAppClientModal({
  poolId,
  appClient,
  onDismiss,
  onDeleted,
}: DeleteAppClientModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteAppClient = useDeleteAppClient(poolId);

  function confirmDelete(): void {
    deleteAppClient.mutate(appClient.clientId, {
      onSuccess: () => {
        notify({ type: 'success', content: `App client ${appClient.clientName} deleted.` });
        onDeleted();
      },
      onError: (error) => reportError(error, `Failed to delete app client ${appClient.clientName}`),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete app client ${appClient.clientName}?`}
      confirmationText={appClient.clientName}
      fieldLabel="To confirm deletion, enter the app client name in the text input field."
      confirmLabel="Delete"
      loading={deleteAppClient.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Delete <b>{appClient.clientName}</b> ({appClient.clientId}) permanently? Apps that use this
      client can no longer sign users in, and its managed login style is deleted with it. This
      action cannot be undone.
    </TypedConfirmationModal>
  );
}
