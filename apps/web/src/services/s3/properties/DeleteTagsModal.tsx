import { FormModal } from '../../../components/FormModal';
import type { FailureMessage } from '../../../shell/notifications';

interface DeleteTagsModalProps {
  tagKeys: string[];
  isDeleting: boolean;
  error: FailureMessage | undefined;
  onDismiss: () => void;
  onConfirm: () => void;
}

export function DeleteTagsModal({
  tagKeys,
  isDeleting,
  error,
  onDismiss,
  onConfirm,
}: DeleteTagsModalProps) {
  return (
    <FormModal
      size="medium"
      header={tagKeys.length === 1 ? 'Delete tag?' : 'Delete tags?'}
      saveLabel="Delete"
      saving={isDeleting}
      saveDisabled={tagKeys.length === 0}
      error={error}
      onSave={onConfirm}
      onDismiss={onDismiss}
    >
      The following tags will be removed from this bucket: <strong>{tagKeys.join(', ')}</strong>
    </FormModal>
  );
}
