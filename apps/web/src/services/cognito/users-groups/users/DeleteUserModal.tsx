import { useNotifications, useReportError } from '../../../../shell/notifications';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { userDisplayName } from '../user-format';
import { useDeleteUser } from '../users-groups-queries';
import type { CognitoUser } from '../users-groups-types';

interface DeleteUserModalProps {
  poolId: string;
  user: CognitoUser;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture. Mount it while it is open. */
export function DeleteUserModal({ poolId, user, onDismiss, onDeleted }: DeleteUserModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteUser = useDeleteUser(poolId);
  const displayName = userDisplayName(user);

  function confirmDelete(): void {
    deleteUser.mutate(user.userName, {
      onSuccess: () => {
        notify({ type: 'success', content: `User ${displayName} deleted.` });
        onDeleted();
      },
      onError: (error) => reportError(error, `Failed to delete user ${displayName}`),
      onSettled: onDismiss,
    });
  }

  return (
    <ConfirmActionModal
      header="Delete user?"
      confirmLabel="Delete"
      loading={deleteUser.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Delete user <b>{displayName}</b> permanently? The user can no longer sign in, and the user is
      removed from every group. This action cannot be undone.
    </ConfirmActionModal>
  );
}
