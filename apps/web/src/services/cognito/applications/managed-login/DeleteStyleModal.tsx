import { useNotifications, useReportError } from '../../../../shell/notifications';
import { DeleteConfirmationModal } from '../../components/DeleteConfirmationModal';
import { useDeleteStyle } from '../applications-queries';
import type { ManagedLoginStyle } from '../applications-types';

export function DeleteStyleModal({
  poolId,
  style,
  onDismiss,
  onDeleted,
}: {
  poolId: string;
  style: ManagedLoginStyle;
  onDismiss: () => void;
  onDeleted: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteStyle = useDeleteStyle(poolId);
  const clientNames = style.appClients.map(({ clientId, clientName }) => clientName ?? clientId);

  function confirmDelete(): void {
    deleteStyle.mutate(style.managedLoginBrandingId, {
      onSuccess: () => {
        notify({ type: 'success', content: `Style ${style.managedLoginBrandingId} deleted.` });
        onDeleted();
      },
      onError: (error) => reportError(error, 'Failed to delete style'),
      onSettled: onDismiss,
    });
  }

  return (
    <DeleteConfirmationModal
      title="Delete style?"
      loading={deleteStyle.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Delete the style <b>{style.managedLoginBrandingId}</b>?{' '}
      {clientNames.length > 0
        ? `The managed login pages of ${clientNames.join(', ')} lose their custom branding.`
        : 'No app client uses it.'}
    </DeleteConfirmationModal>
  );
}
