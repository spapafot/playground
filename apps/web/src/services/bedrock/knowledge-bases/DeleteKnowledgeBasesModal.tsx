import Box from '@cloudscape-design/components/box';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteKnowledgeBases } from './knowledge-bases-queries';

const CONFIRMATION_TEXT = 'delete';

interface DeleteKnowledgeBasesModalProps {
  knowledgeBases: ReadonlyArray<{ id: string; name: string; type: string | null }>;
  onDismiss: () => void;
  onDeleted: () => void;
}

/**
 * The emulator answers DELETING and drops the Knowledge Base a few seconds later, together with
 * its data sources, which AWS asks to remove first. Mount it only while it is open.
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
  const hasOwnStore = knowledgeBases.some(({ type }) => type === 'VECTOR');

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
      title={isSingle ? 'Delete Knowledge Base' : 'Delete Knowledge Bases'}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm this delete, type '${CONFIRMATION_TEXT}'.`}
      confirmLabel="Delete"
      loading={deleteKnowledgeBases.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <Box variant="p">
        Permanently delete <b>{knowledgeBases.map(({ name }) => name).join(', ')}</b>? You
        can&apos;t undo this action.
      </Box>
      <Box variant="p">
        {isSingle
          ? 'If deleted, any resource using this Knowledge Base will experience runtime errors. Its data sources and their sync history are deleted too.'
          : 'If deleted, any resource using these Knowledge Bases will experience runtime errors. Their data sources and sync history are deleted too.'}
      </Box>
      {hasOwnStore && (
        <Box variant="p">
          The vector store is not deleted. You can delete an S3 vector index and its bucket in
          Amazon S3, and an OpenSearch Serverless collection with the AWS CLI.
        </Box>
      )}
      <Box variant="p">
        To avoid accidental deletions, we ask you to provide additional written consent.
      </Box>
    </TypedConfirmationModal>
  );
}
