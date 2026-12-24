import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE } from '../../../../components/TablePreferences';
import { AddUserToGroupModal } from '../components/AddUserToGroupModal';
import { ConfirmationStatus } from '../components/ConfirmationStatus';
import { RemoveFromGroupModal } from '../components/RemoveFromGroupModal';
import { UserStatusIndicator } from '../components/UserStatusIndicator';
import { formatValue, userDisplayName } from '../user-format';
import { usersGroupsPaths } from '../users-groups-paths';
import { useGroupMembers, useUsers } from '../users-groups-queries';
import type { CognitoUser } from '../users-groups-types';
import { findSelectedRow } from '../../selected-row';

function columnDefinitions(poolId: string): TableProps.ColumnDefinition<CognitoUser>[] {
  return [
    {
      id: 'userName',
      header: 'User name',
      cell: (user) => (
        <RouterLink href={usersGroupsPaths.user(poolId, user.userName)}>{user.userName}</RouterLink>
      ),
      isRowHeader: true,
    },
    { id: 'email', header: 'Email address', cell: (user) => formatValue(user.email) },
    {
      id: 'confirmationStatus',
      header: 'Confirmation status',
      cell: (user) => <ConfirmationStatus status={user.userStatus} />,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (user) => <UserStatusIndicator enabled={user.enabled} />,
    },
  ];
}

/** The group page's "Group members" (built without a capture). */
export function GroupMembersTable({ poolId, groupName }: { poolId: string; groupName: string }) {
  const members = useGroupMembers(poolId, groupName);
  const allUsers = useUsers(poolId, undefined);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  // Kept apart from the selection, which the refreshed list drops before the dialog reports success
  const [removing, setRemoving] = useState<CognitoUser | null>(null);
  const { items, actions, collectionProps, paginationProps } = useCollection(members.data ?? [], {
    pagination: { pageSize: DEFAULT_PAGE_SIZE },
    selection: { trackBy: 'userName' },
  });
  const selectedUser = findSelectedRow(members.data, collectionProps.selectedItems, 'userName');
  const memberNames = new Set((members.data ?? []).map((user) => user.userName));
  const userOptions = (allUsers.data ?? [])
    .filter((user) => !memberNames.has(user.userName))
    .map((user) => ({
      value: user.userName,
      label: userDisplayName(user),
      description: user.userName === userDisplayName(user) ? undefined : user.userName,
    }));

  if (members.error) {
    return (
      <ResourceErrorAlert
        error={members.error}
        resourceLabel="group members"
        onRetry={() => void members.refetch()}
      />
    );
  }

  return (
    <>
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions(poolId)}
        variant="container"
        selectionType="single"
        trackBy="userName"
        loading={members.isPending}
        loadingText="Loading group members"
        ariaLabels={{
          selectionGroupLabel: 'Items selection',
          itemSelectionLabel: (_selection, user) => `Select ${user.userName}`,
          tableLabel: 'Group members',
        }}
        empty={
          <EmptyState
            title="No group members"
            description="No users belong to this group."
            action={<Button onClick={() => setIsAddModalOpen(true)}>Add user to group</Button>}
          />
        }
        header={
          <Header
            variant="h2"
            counter={`(${members.data?.length ?? 0})`}
            info={<InfoLink topic="Group members" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!selectedUser} onClick={() => setRemoving(selectedUser ?? null)}>
                  Remove user from group
                </Button>
                <Button onClick={() => setIsAddModalOpen(true)}>Add user to group</Button>
              </SpaceBetween>
            }
          >
            Group members
          </Header>
        }
        pagination={<Pagination {...paginationProps} />}
      />
      {isAddModalOpen && (
        <AddUserToGroupModal
          poolId={poolId}
          pick="user"
          fixedName={groupName}
          fixedLabel={groupName}
          options={userOptions}
          optionsLoading={allUsers.isPending}
          onDismiss={() => setIsAddModalOpen(false)}
        />
      )}
      {removing && (
        <RemoveFromGroupModal
          poolId={poolId}
          groupName={groupName}
          userName={removing.userName}
          userLabel={userDisplayName(removing)}
          onDismiss={() => setRemoving(null)}
          onRemoved={() => actions.setSelectedItems([])}
        />
      )}
    </>
  );
}
