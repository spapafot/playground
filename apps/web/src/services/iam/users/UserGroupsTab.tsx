import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { iamPaths } from '../iam-paths';
import { useGroups, useRemoveUserFromGroups } from '../iam-queries';
import type { PolicyReference, UserDetail } from '../iam-types';

const GROUPS_DESCRIPTION =
  'A user group is a collection of IAM users. Use groups to specify permissions for a ' +
  'collection of users. A user can be a member of up to 10 groups at a time.';

interface MembershipRow {
  groupName: string;
  attachedPolicies: PolicyReference[];
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<MembershipRow>[] = [
  {
    id: 'groupName',
    header: 'Group name',
    cell: (row) => <RouterLink href={iamPaths.group(row.groupName)}>{row.groupName}</RouterLink>,
    sortingField: 'groupName',
    isRowHeader: true,
  },
  {
    id: 'attachedPolicies',
    header: 'Attached policies',
    cell: (row) =>
      row.attachedPolicies.length === 0 ? (
        EMPTY_VALUE
      ) : (
        <SpaceBetween direction="horizontal" size="xs">
          {row.attachedPolicies.map((policy) => (
            <RouterLink key={policy.policyArn} href={iamPaths.policy(policy.policyArn)}>
              {policy.policyName}
            </RouterLink>
          ))}
        </SpaceBetween>
      ),
  },
];

interface RemoveFromGroupsModalProps {
  userName: string;
  groupNames: string[];
  onDismiss: () => void;
  onRemoved: () => void;
}

/** Built without a capture: confirms "Remove" before the user leaves the groups. */
function RemoveFromGroupsModal({
  userName,
  groupNames,
  onDismiss,
  onRemoved,
}: RemoveFromGroupsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const removeFromGroups = useRemoveUserFromGroups(userName);

  function remove(): void {
    removeFromGroups.mutate(groupNames, {
      onSuccess: ({ succeeded, failures }) => {
        if (succeeded.length > 0) {
          notify({
            type: 'success',
            content: `Removed ${userName} from ${succeeded.join(', ')}.`,
          });
        }
        for (const { item, error } of failures) {
          reportError(error, `Failed to remove ${userName} from ${item}`);
        }
        onRemoved();
      },
      onError: (error) => reportError(error, 'Failed to remove the user from groups'),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header="Remove user from groups?"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={removeFromGroups.isPending} onClick={remove}>
              Remove
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Remove <b>{userName}</b> from {groupNames.join(', ')}? The user loses the permissions of these
      groups.
    </Modal>
  );
}

/** The "User groups membership" table of the user Groups tab. */
export function UserGroupsTab({
  user,
  lockedReason,
}: {
  user: UserDetail;
  /** Why the user's groups can't be changed (protected-entities.ts), if they can't. */
  lockedReason?: string;
}) {
  const navigate = useNavigate();
  const groups = useGroups();
  const [isRemoveModalOpen, setIsRemoveModalOpen] = useState(false);
  const rows: MembershipRow[] = user.groupNames.map((groupName) => ({
    groupName,
    attachedPolicies:
      groups.data?.find((group) => group.groupName === groupName)?.attachedPolicies ?? [],
  }));

  const { items, actions, collectionProps } = useCollection(rows, {
    sorting: { defaultState: { sortingColumn: { sortingField: 'groupName' } } },
    selection: { trackBy: 'groupName' },
  });
  const selectedRows = collectionProps.selectedItems ?? [];

  return (
    <>
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        selectionType="multi"
        trackBy="groupName"
        variant="container"
        ariaLabels={{
          selectionGroupLabel: 'Group selection',
          allItemsSelectionLabel: () => 'Select all groups',
          itemSelectionLabel: (_selection, row) => `Select ${row.groupName}`,
          tableLabel: 'User groups membership',
        }}
        header={
          <Header
            description={GROUPS_DESCRIPTION}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={selectedRows.length === 0 || lockedReason !== undefined}
                  disabledReason={lockedReason}
                  onClick={() => setIsRemoveModalOpen(true)}
                >
                  Remove
                </Button>
                <Button
                  disabled={lockedReason !== undefined}
                  disabledReason={lockedReason}
                  onClick={() => navigate(iamPaths.addUserToGroups(user.userName))}
                >
                  Add user to groups
                </Button>
              </SpaceBetween>
            }
          >
            User groups membership
          </Header>
        }
        empty={
          <EmptyState title="No resources" description="This user does not belong to any groups." />
        }
      />
      {isRemoveModalOpen && (
        <RemoveFromGroupsModal
          userName={user.userName}
          groupNames={selectedRows.map((row) => row.groupName)}
          onDismiss={() => setIsRemoveModalOpen(false)}
          onRemoved={() => actions.setSelectedItems([])}
        />
      )}
    </>
  );
}
