import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';
import type { IdentityPoolSummary } from './identity-pool-types';
import { useDeleteIdentityPool } from './identity-pools-queries';

interface DeleteIdentityPoolModalProps {
  pool: IdentityPoolSummary;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture, from console conventions. Mount it only while it is open. */
export function DeleteIdentityPoolModal({
  pool,
  onDismiss,
  onDeleted,
}: DeleteIdentityPoolModalProps) {
  const { notify } = useNotifications();
  const deletePool = useDeleteIdentityPool();
  const failure = dialogFailure(deletePool.error, 'Failed to delete identity pool');

  function confirmDelete(): void {
    deletePool.mutate(pool.id, {
      onSuccess: () => {
        notify({ type: 'success', content: `Identity pool ${pool.name} deleted.` });
        onDeleted();
      },
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete identity pool ${pool.name}?`}
      confirmationText={pool.name}
      fieldLabel="To confirm deletion, enter the identity pool name in the text input field."
      confirmLabel="Delete"
      loading={deletePool.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">
          Delete <b>{pool.name}</b> ({pool.id}) permanently? Your app can no longer get credentials
          for its users, and all identities of the pool are deleted. Its IAM roles stay. This action
          cannot be undone.
        </Box>
        {failure && <DialogError error={failure} />}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
