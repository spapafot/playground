import { useNotifications, useReportError } from '../../../../../shell/notifications';
import { DeleteConfirmationModal } from '../../components/DeleteConfirmationModal';
import { useDeleteLibrary } from './library-queries';

interface DeleteLibraryModalProps {
  library: { arn: string; name: string };
  onDismiss: () => void;
  onDeleted?: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DeleteLibraryModal({ library, onDismiss, onDeleted }: DeleteLibraryModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteLibrary = useDeleteLibrary();

  function confirm(): void {
    deleteLibrary.mutate(library.arn, {
      onSuccess: () => {
        notify({ type: 'success', content: `Library ${library.name} deleted.` });
        onDeleted?.();
      },
      onError: (error) => reportError(error, `Failed to delete library ${library.name}`),
      onSettled: onDismiss,
    });
  }

  return (
    <DeleteConfirmationModal
      title={`Delete library ${library.name}?`}
      isDeleting={deleteLibrary.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      Delete the library <b>{library.name}</b> and all its custom vocabulary lists? Take the library
      out of its projects first. You can&apos;t undo this action.
    </DeleteConfirmationModal>
  );
}
