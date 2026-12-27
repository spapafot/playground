import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDeleteDocuments } from '../knowledge-bases-queries';

const CONFIRMATION_TEXT = 'delete';

interface DeleteDocumentsModalProps {
  knowledgeBaseId: string;
  dataSourceId: string;
  dataSourceType: 'CUSTOM' | 'S3';
  ids: readonly string[];
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DeleteDocumentsModal({
  knowledgeBaseId,
  dataSourceId,
  dataSourceType,
  ids,
  onDismiss,
  onDeleted,
}: DeleteDocumentsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteDocuments = useDeleteDocuments();
  const label = ids.length === 1 ? `document ${ids[0]}` : `${ids.length} documents`;

  function confirmDelete(): void {
    deleteDocuments.mutate(
      { knowledgeBaseId, dataSourceId, dataSourceType, ids: [...ids] },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: ids.length === 1 ? `Deleting ${label}.` : `Deleting ${ids.length} documents.`,
          });
          onDeleted();
        },
        onError: (error) => reportError(error, 'Failed to delete the documents'),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <TypedConfirmationModal
      visible
      title={ids.length === 1 ? 'Delete document' : 'Delete documents'}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={deleteDocuments.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Delete {label} from the Knowledge Base?{' '}
      {dataSourceType === 'S3'
        ? 'The files stay in Amazon S3. The next sync adds those at the S3 URI of the data source again.'
        : "You can't undo this action."}
    </TypedConfirmationModal>
  );
}
