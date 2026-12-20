import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { LastActivityTable } from '../components/LastActivityTable';
import { useDeleteUsers } from '../iam-queries';
import type { UserSummary } from '../iam-types';

const CONFIRMATION_TEXT = 'confirm';

interface DeleteUsersModalProps {
  users: Pick<UserSummary, 'userName' | 'passwordLastUsed'>[];
  onDismiss: () => void;
  /** Called with the names of the users that were deleted. */
  onDeleted: (userNames: string[]) => void;
}

/** The captured "Delete user" dialog; mount it only while it is open. */
export function DeleteUsersModal({ users, onDismiss, onDeleted }: DeleteUsersModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteUsers = useDeleteUsers();
  const [firstUser] = users;
  const isSingle = users.length === 1 && firstUser !== undefined;

  function confirmDelete(): void {
    deleteUsers.mutate(
      users.map((user) => user.userName),
      {
        onSuccess: ({ succeeded, failures }) => {
          if (succeeded.length > 0) {
            const subject = succeeded.length === 1 ? `User ${succeeded[0]}` : 'Users';
            notify({ type: 'success', content: `${subject} deleted.` });
            onDeleted(succeeded);
          }
          for (const { item, error } of failures) {
            reportError(error, `Failed to delete user ${item}`);
          }
        },
        onError: (error) => reportError(error, 'Failed to delete users'),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <TypedConfirmationModal
      visible
      title={isSingle ? `Delete ${firstUser.userName}?` : `Delete ${users.length} users?`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm this deletion, type "${CONFIRMATION_TEXT}".`}
      confirmLabel="Delete user"
      loading={deleteUsers.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">
          {isSingle ? (
            <>
              Delete <b>{firstUser.userName}</b> permanently?
            </>
          ) : (
            'Delete the selected users permanently?'
          )}{' '}
          {/* The console's text for one user; several users get "their" */}
          This will also delete all {isSingle ? 'its' : 'their'} user data, security credentials and
          inline policies.
        </Box>
        <LastActivityTable
          nameHeader="User name"
          rows={users.map((user) => ({ name: user.userName, lastUsedDate: user.passwordLastUsed }))}
        />
        <Box variant="p">
          To avoid accidental deletions, we ask you to provide additional written consent.
        </Box>
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
