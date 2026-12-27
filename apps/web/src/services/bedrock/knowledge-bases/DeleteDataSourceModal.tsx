import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { hasSyncs, MANAGED_CONNECTOR_TYPE } from './knowledge-bases-format';
import { useDeleteDataSource } from './knowledge-bases-queries';
import type { DataSource } from './knowledge-bases-types';

const CONFIRMATION_TEXT = 'delete';

interface DeleteDataSourceModalProps {
  knowledgeBaseId: string;
  dataSource: Pick<DataSource, 'id' | 'name' | 'type' | 'dataDeletionPolicy'>;
  onDismiss: () => void;
  onDeleted: () => void;
}

/**
 * What happens to the content that the data source added. Only a vector store keeps it, also
 * without a policy: the emulator deletes that of a managed connector anyway.
 */
function deletionText(dataSource: DeleteDataSourceModalProps['dataSource']): string {
  const { type, dataDeletionPolicy } = dataSource;
  const list = hasSyncs(dataSource) ? 'sync history' : 'list of documents';
  if (type === MANAGED_CONNECTOR_TYPE || dataDeletionPolicy === 'DELETE') {
    return `Deleting the data source also deletes its ${list} and the content that it added to the Knowledge Base.`;
  }
  const reason =
    dataDeletionPolicy === null
      ? 'It has no data deletion policy'
      : 'Its data deletion policy is Retain';
  return `Deleting the data source also deletes its ${list}. ${reason}: the content that it added stays in the vector store, and the Knowledge Base still finds it.`;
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
      {deletionText(dataSource)} You can&apos;t undo this action.
    </TypedConfirmationModal>
  );
}
