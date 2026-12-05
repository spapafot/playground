import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';
import { useDeleteUserPool } from './pools-queries';

interface DeleteUserPoolModalProps {
  pool: { id: string; name: string };
  onDismiss: () => void;
  onDeleted: () => void;
}

/**
 * Built without a capture, from console conventions. The emulator refuses a pool with deletion
 * protection; the dialog stays open and shows why. Mount it only while it is open.
 */
export function DeleteUserPoolModal({ pool, onDismiss, onDeleted }: DeleteUserPoolModalProps) {
  const { notify } = useNotifications();
  const deletePool = useDeleteUserPool(() => {
    notify({ type: 'success', content: `User pool ${pool.name} deleted.` });
    onDeleted();
  });

  function confirmDelete(): void {
    deletePool.mutate(pool.id);
  }

  function dismiss(): void {
    deletePool.reset();
    onDismiss();
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete user pool ${pool.name}?`}
      confirmationText={pool.name}
      fieldLabel="To confirm deletion, enter the user pool name in the text input field."
      confirmLabel="Delete"
      loading={deletePool.isPending}
      onConfirm={confirmDelete}
      onDismiss={dismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">
          Delete <b>{pool.name}</b> ({pool.id}) permanently? Its users, groups, app clients and
          domain are deleted with it. This action cannot be undone.
        </Box>
        {deletePool.error && (
          <Alert type="error" header="Failed to delete user pool">
            {deletePool.error.message}
          </Alert>
        )}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
