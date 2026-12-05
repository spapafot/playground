import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteDataSource } from './knowledge-bases-queries';

const CONFIRMATION_TEXT = 'delete';

interface DeleteDataSourceModalProps {
  knowledgeBaseId: string;
  dataSource: { id: string; name: string };
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DeleteDataSourceModal({
  knowledgeBaseId,
  dataSource,
  onDismiss,
  onDeleted,
}: DeleteDataSourceModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteDataSource = useDeleteDataSource();

  function confirmDelete(): void {
    deleteDataSource.mutate(
      { knowledgeBaseId, dataSourceId: dataSource.id },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Data source ${dataSource.name} is being deleted.` });
          onDeleted();
        },
        onError: (error) => reportError(error, 'Failed to delete data source'),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete data source ${dataSource.name}?`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={deleteDataSource.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Deleting the data source also deletes its sync history and the content it added to the
      Knowledge Base. You can&apos;t undo this action.
    </TypedConfirmationModal>
  );
}
