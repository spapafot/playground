import Box from '@cloudscape-design/components/box';

import { dialogFailure } from '../../../components/dialog-failure';
import { useNotifications } from '../../../shell/notifications';
import { useDeleteChangeSet } from '../cloudformation-queries';
import type { ChangeSetSummary } from '../cloudformation-types';
import { ConfirmByNameModal } from './ConfirmByNameModal';

interface DeleteChangeSetModalProps {
  stackId: string;
  changeSet: Pick<ChangeSetSummary, 'id' | 'name'>;
  onDismiss: () => void;
  /** For the change set's own page, which has nothing left to show. */
  onDeleted?: () => void;
}

export function DeleteChangeSetModal({
  stackId,
  changeSet: { id, name },
  onDismiss,
  onDeleted,
}: DeleteChangeSetModalProps) {
  const { notify } = useNotifications();
  const deleteChangeSet = useDeleteChangeSet(stackId, id);

  function confirm(): void {
    deleteChangeSet.mutate(undefined, {
      onSuccess: () => {
        notify({ type: 'success', content: `Change set ${name} is deleted.` });
        onDismiss();
        onDeleted?.();
      },
    });
  }

  return (
    <ConfirmByNameModal
      header={`Delete ${name}?`}
      name={name}
      fieldLabel={`Type "${name}" to confirm deletion of the change set.`}
      confirmLabel="Delete"
      isConfirming={deleteChangeSet.isPending}
      error={dialogFailure(deleteChangeSet.error, `Failed to delete ${name}`)}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <Box>
        Delete change set <b>{name}</b> permanently? This action cannot be undone.
      </Box>
    </ConfirmByNameModal>
  );
}
