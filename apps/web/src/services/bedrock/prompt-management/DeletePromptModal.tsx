import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeletePrompt, useDeletePromptVersion } from './prompt-queries';

// The word that the AWS documentation names for prompts and their versions
const CONFIRMATION_TEXT = 'confirm';
const FIELD_LABEL = `To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`;

interface DeletePromptModalProps {
  prompt: { id: string; name: string };
  onDismiss: () => void;
  onDeleted?: () => void;
}

export function DeletePromptModal({ prompt, onDismiss, onDeleted }: DeletePromptModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deletePrompt = useDeletePrompt();

  function confirmDelete(): void {
    deletePrompt.mutate(prompt.id, {
      onSuccess: () => {
        notify({ type: 'success', content: `Prompt ${prompt.name} deleted.` });
        onDeleted?.();
      },
      onError: (error) => reportError(error, 'Failed to delete prompt'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete prompt?"
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={FIELD_LABEL}
      confirmLabel="Delete"
      loading={deletePrompt.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      {`Deleting ${prompt.name} also deletes all its versions. Resources that use the prompt might get errors at run time. You can't undo this action.`}
    </TypedConfirmationModal>
  );
}

interface DeletePromptVersionModalProps extends DeletePromptModalProps {
  version: string;
}

export function DeletePromptVersionModal({
  prompt,
  version,
  onDismiss,
  onDeleted,
}: DeletePromptVersionModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteVersion = useDeletePromptVersion(prompt.id);

  function confirmDelete(): void {
    deleteVersion.mutate(version, {
      onSuccess: () => {
        notify({ type: 'success', content: `Version ${version} of ${prompt.name} deleted.` });
        onDeleted?.();
      },
      onError: (error) => reportError(error, 'Failed to delete version'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete version ${version}?`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={FIELD_LABEL}
      confirmLabel="Delete"
      loading={deleteVersion.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      {`Resources that use version ${version} of ${prompt.name} might get errors at run time. You can't undo this action.`}
    </TypedConfirmationModal>
  );
}
