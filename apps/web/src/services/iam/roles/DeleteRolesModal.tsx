import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { LastActivityTable } from '../components/LastActivityTable';
import { useDeleteRoles } from '../iam-queries';
import type { RoleSummary } from '../iam-types';
import { InstanceProfileAlerts } from './InstanceProfileAlerts';
import { useRoleInstanceProfiles } from './role-instance-profiles';

/** Several roles at once are confirmed with this word (convention). */
const BATCH_CONFIRMATION_TEXT = 'delete';

interface DeleteRolesModalProps {
  roles: Pick<RoleSummary, 'roleName' | 'lastUsedDate'>[];
  onDismiss: () => void;
  /** Called with the names of the roles that were deleted. */
  onDeleted: (roleNames: string[]) => void;
}

function alsoDeletedText(roleCount: number, profileNames: readonly string[]): string {
  const policies = `all ${roleCount === 1 ? 'its' : 'their'} inline policies`;
  if (profileNames.length === 0) return `This will also delete ${policies}.`;
  const noun = profileNames.length === 1 ? 'instance profile' : 'instance profiles';
  return `This will also delete ${policies} and the ${noun} ${profileNames.join(', ')}.`;
}

/** The captured "Delete role" dialog; mount it only while it is open. */
export function DeleteRolesModal({ roles, onDismiss, onDeleted }: DeleteRolesModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteRoles = useDeleteRoles();
  const profiles = useRoleInstanceProfiles(roles.map((role) => role.roleName));
  const deletedNames = profiles.deleted.map((profile) => profile.name);
  const [firstRole] = roles;
  const isSingle = roles.length === 1 && firstRole !== undefined;
  const confirmationText = isSingle ? firstRole.roleName : BATCH_CONFIRMATION_TEXT;

  function confirmDelete(): void {
    deleteRoles.mutate(
      roles.map((role) => role.roleName),
      {
        onSuccess: ({ succeeded, failures }) => {
          if (succeeded.length > 0) {
            const subject = succeeded.length === 1 ? `Role ${succeeded[0]}` : 'Roles';
            notify({ type: 'success', content: `${subject} deleted.` });
            onDeleted(succeeded);
          }
          for (const { item, error } of failures) {
            reportError(error, `Failed to delete role ${item}`);
          }
        },
        onError: (error) => reportError(error, 'Failed to delete roles'),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <TypedConfirmationModal
      visible
      title={isSingle ? `Delete ${firstRole.roleName}?` : `Delete ${roles.length} roles?`}
      confirmationText={confirmationText}
      fieldLabel={
        isSingle
          ? 'To confirm deletion, enter the role name in the text input field.'
          : `To confirm deletion, enter "${BATCH_CONFIRMATION_TEXT}" in the text input field.`
      }
      confirmLabel="Delete"
      loading={deleteRoles.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">
          {isSingle ? (
            <>
              Delete <b>{firstRole.roleName}</b> permanently?
            </>
          ) : (
            'Delete the selected roles permanently?'
          )}{' '}
          {alsoDeletedText(roles.length, deletedNames)}
        </Box>
        <InstanceProfileAlerts profiles={profiles} />
        <LastActivityTable
          nameHeader="Role name"
          rows={roles.map((role) => ({ name: role.roleName, lastUsedDate: role.lastUsedDate }))}
        />
        <Box variant="p">This action cannot be undone.</Box>
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
