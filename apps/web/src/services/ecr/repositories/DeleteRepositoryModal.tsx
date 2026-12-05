import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteRepository } from '../ecr-queries';

const CONFIRMATION_TEXT = 'delete';

interface DeleteRepositoryModalProps {
  repositoryName: string;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture, from console conventions. Mount it only while it is open. */
export function DeleteRepositoryModal({
  repositoryName,
  onDismiss,
  onDeleted,
}: DeleteRepositoryModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteRepository = useDeleteRepository();

  function confirmDelete(): void {
    deleteRepository.mutate(repositoryName, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully deleted private repository, ${repositoryName}.`,
        });
        onDeleted();
      },
      onError: (error) => reportError(error, 'Failed to delete repository'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete ${repositoryName}?`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={deleteRepository.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Deleting a repository also deletes all of its images. You can&apos;t undo this action.
    </TypedConfirmationModal>
  );
}
