import SpaceBetween from '@cloudscape-design/components/space-between';

import { TypedConfirmationModal } from '../../../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../../../shell/notifications';
import { useDeleteLibrary } from './library-queries';

const CONFIRMATION_TEXT = 'confirm';

interface DeleteLibraryModalProps {
  library: { arn: string; name: string };
  onDismiss: () => void;
  onDeleted?: () => void;
}

/** Mount it only while it is open. */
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
    <TypedConfirmationModal
      visible
      title={`Delete "${library.name}" library`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm this deletion, type "${CONFIRMATION_TEXT}".`}
      confirmLabel="Delete"
      loading={deleteLibrary.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <div>
          <b>Permanently delete &quot;{library.name}&quot; library?</b> You cannot undo this action.
          Take the library out of its projects first.
        </div>
        <div>To avoid accidental deletions, we ask you to provide additional written consent.</div>
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
