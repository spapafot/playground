import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteSecurityGroups } from './security-groups-queries';
import type { SecurityGroupSummary } from './security-group-types';

/** The console guards the delete with a typed word (convention: "delete"). */
const CONFIRMATION_TEXT = 'delete';

interface DeleteSecurityGroupsModalProps {
  groups: readonly Pick<SecurityGroupSummary, 'groupId' | 'groupName'>[];
  onDismiss: () => void;
  /** Called with the IDs of the groups that were deleted. */
  onDeleted: (groupIds: string[]) => void;
}

/** "Delete security groups"; mount it only while it is open. */
export function DeleteSecurityGroupsModal({
  groups,
  onDismiss,
  onDeleted,
}: DeleteSecurityGroupsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteGroups = useDeleteSecurityGroups();

  function confirmDelete(): void {
    deleteGroups.mutate(
      groups.map((group) => group.groupId),
      {
        onSuccess: ({ succeeded, failures }) => {
          if (succeeded.length > 0) {
            notify({
              type: 'success',
              content:
                succeeded.length === 1
                  ? `Successfully deleted security group ${succeeded[0]}`
                  : `Successfully deleted ${succeeded.length} security groups`,
            });
            onDeleted(succeeded);
          }
          for (const { item, error } of failures) {
            reportError(error, `Failed to delete security group ${item}`);
          }
        },
        onError: (error) => reportError(error, 'Failed to delete security groups'),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete security groups"
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={deleteGroups.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="s">
        <Box variant="p">Are you sure that you want to delete the following security groups?</Box>
        <ul>
          {groups.map((group) => (
            <li key={group.groupId}>
              <b>{group.groupId}</b> - {group.groupName}
            </li>
          ))}
        </ul>
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
