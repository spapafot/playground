import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteApis } from '../apigateway-queries';

const CONFIRMATION_TEXT = 'confirm';

interface DeleteRestApiModalProps {
  apiId: string;
  apiName: string;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DeleteRestApiModal({
  apiId,
  apiName,
  onDismiss,
  onDeleted,
}: DeleteRestApiModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteApis = useDeleteApis();

  function confirmDelete(): void {
    deleteApis.mutate([{ id: apiId, protocol: 'REST' }], {
      onSuccess: ({ failures }) => {
        const failure = failures[0];
        if (failure) {
          reportError(failure.error, `Failed to delete API ${apiName}`);
          onDismiss();
          return;
        }
        notify({ type: 'success', content: `Successfully deleted API ${apiName}.` });
        onDeleted();
      },
      onError: (error) => {
        reportError(error, `Failed to delete API ${apiName}`);
        onDismiss();
      },
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete API"
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, enter "${CONFIRMATION_TEXT}" in the text input field.`}
      confirmLabel="Delete"
      loading={deleteApis.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      This will permanently delete the API <b>{apiName}</b> with its resources, methods and stages.
      You can&apos;t undo this action.
    </TypedConfirmationModal>
  );
}
