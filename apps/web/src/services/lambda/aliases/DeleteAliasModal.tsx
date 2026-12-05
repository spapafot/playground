import { useNotifications, useReportError } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { useDeleteAlias } from '../lambda-queries';

interface DeleteAliasModalProps {
  functionName: string;
  aliasName: string;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture. */
export function DeleteAliasModal({
  functionName,
  aliasName,
  onDismiss,
  onDeleted,
}: DeleteAliasModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteAlias = useDeleteAlias(functionName);

  function confirmDelete(): void {
    deleteAlias.mutate(aliasName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Alias ${aliasName} deleted successfully.` });
        onDeleted();
      },
      onError: (error) => reportError(error, `Failed to delete alias ${aliasName}`),
      onSettled: onDismiss,
    });
  }

  return (
    <ConfirmModal
      title={`Delete alias ${aliasName}`}
      confirmLabel="Delete"
      loading={deleteAlias.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Are you sure you want to delete the alias <b>{aliasName}</b>? Callers that invoke the function
      through it stop working. The versions it points to are kept.
    </ConfirmModal>
  );
}
