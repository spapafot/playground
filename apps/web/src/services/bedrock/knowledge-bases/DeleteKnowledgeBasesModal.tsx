import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteKnowledgeBases } from './knowledge-bases-queries';

const CONFIRMATION_TEXT = 'delete';

interface DeleteKnowledgeBasesModalProps {
  knowledgeBases: ReadonlyArray<{ id: string; name: string }>;
  onDismiss: () => void;
  onDeleted: () => void;
}

/**
 * Built without a capture. The emulator answers DELETING and drops the Knowledge Base a few
 * seconds later, together with its data sources. Mount it only while it is open.
 */
export function DeleteKnowledgeBasesModal({
  knowledgeBases,
  onDismiss,
  onDeleted,
}: DeleteKnowledgeBasesModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteKnowledgeBases = useDeleteKnowledgeBases();
  const [first] = knowledgeBases;
  const isSingle = knowledgeBases.length === 1;

  function confirmDelete(): void {
    deleteKnowledgeBases.mutate(
      knowledgeBases.map(({ id }) => id),
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content:
              isSingle && first
                ? `Knowledge Base ${first.name} is being deleted.`
                : `${knowledgeBases.length} Knowledge Bases are being deleted.`,
          });
          onDeleted();
        },
        onError: (error) => reportError(error, 'Failed to delete Knowledge Base'),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <TypedConfirmationModal
      visible
      title={
        isSingle ? 'Delete Knowledge Base?' : `Delete ${knowledgeBases.length} Knowledge Bases?`
      }
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={deleteKnowledgeBases.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      {isSingle && first
        ? `Deleting ${first.name} also deletes its data sources and their sync history. You can't undo this action.`
        : `Deleting ${knowledgeBases.map(({ name }) => name).join(', ')} also deletes their data sources and sync history. You can't undo this action.`}
    </TypedConfirmationModal>
  );
}
