import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteDataSource } from './knowledge-bases-queries';
import type { DataSource } from './knowledge-bases-types';

const CONFIRMATION_TEXT = 'delete';
const MANAGED_CONNECTOR_TYPE = 'MANAGED_KNOWLEDGE_BASE_CONNECTOR';

interface DeleteDataSourceModalProps {
  knowledgeBaseId: string;
  dataSource: Pick<DataSource, 'id' | 'name' | 'type' | 'dataDeletionPolicy'>;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Only a vector store keeps content: the emulator deletes that of a managed connector anyway. */
function keepsContent({
  type,
  dataDeletionPolicy,
}: DeleteDataSourceModalProps['dataSource']): boolean {
  return dataDeletionPolicy === 'RETAIN' && type !== MANAGED_CONNECTOR_TYPE;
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
      {keepsContent(dataSource)
        ? 'Deleting the data source also deletes its sync history. Its data deletion policy is Retain: the content that it added stays in the vector store, and the Knowledge Base still finds it.'
        : 'Deleting the data source also deletes its sync history and the content that it added to the Knowledge Base.'}{' '}
      You can&apos;t undo this action.
    </TypedConfirmationModal>
  );
}
