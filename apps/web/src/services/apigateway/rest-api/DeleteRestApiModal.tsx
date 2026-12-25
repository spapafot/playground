import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useDeleteApis } from '../apigateway-queries';
import { useFormFlash } from '../../../shell/use-form-flash';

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
  const flash = useFormFlash('apigateway-rest-api-delete-rest-api-modal');
  const deleteApis = useDeleteApis();

  function confirmDelete(): void {
    deleteApis.mutate([{ id: apiId, protocol: 'REST' }], {
      onSuccess: ({ failures }) => {
        const failure = failures[0];
        if (failure) {
          flash.reportFailure(failure.error, `Failed to delete API ${apiName}`);
          onDismiss();
          return;
        }
        flash.reportSuccess(`Successfully deleted API ${apiName}.`);
        onDeleted();
      },
      onError: (error) => {
        flash.reportFailure(error, `Failed to delete API ${apiName}`);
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
