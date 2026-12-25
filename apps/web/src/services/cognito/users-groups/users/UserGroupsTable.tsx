import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { formatCognitoTimeAgo } from '../../cognito-format';
import { findSelectedRow } from '../../selected-row';
import { AddUserToGroupModal } from '../components/AddUserToGroupModal';
import { RemoveFromGroupModal } from '../components/RemoveFromGroupModal';
import { formatValue, userDisplayName } from '../user-format';
import { usersGroupsPaths } from '../users-groups-paths';
import { useGroups, useUserGroups } from '../users-groups-queries';
import type { CognitoGroup, CognitoUser } from '../users-groups-types';

function columnDefinitions(poolId: string): TableProps.ColumnDefinition<CognitoGroup>[] {
  return [
    {
      id: 'groupName',
      header: 'Group name',
      cell: (group) => (
        <RouterLink href={usersGroupsPaths.group(poolId, group.groupName)}>
          {group.groupName}
        </RouterLink>
      ),
      isRowHeader: true,
    },
    { id: 'description', header: 'Description', cell: (group) => formatValue(group.description) },
    { id: 'precedence', header: 'Precedence', cell: (group) => formatValue(group.precedence) },
    {
      id: 'creationDate',
      header: 'Created time',
      cell: (group) => formatCognitoTimeAgo(group.creationDate),
    },
  ];
}

/** The user page's "Group memberships" (built without a capture). */
export function UserGroupsTable({ poolId, user }: { poolId: string; user: CognitoUser }) {
  const memberships = useUserGroups(poolId, user.userName);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [removingGroup, setRemovingGroup] = useState<CognitoGroup | null>(null);
  const allGroups = useGroups(poolId);
  const { items, actions, collectionProps } = useCollection(memberships.data ?? [], {
    selection: { trackBy: 'groupName' },
  });
  const selectedGroup = findSelectedRow(
    memberships.data,
    collectionProps.selectedItems,
    'groupName',
  );
  const memberOf = new Set((memberships.data ?? []).map((group) => group.groupName));
  const groupOptions = (allGroups.data ?? [])
    .filter((group) => !memberOf.has(group.groupName))
    .map((group) => ({
      value: group.groupName,
      label: group.groupName,
      description: group.description ?? undefined,
    }));
  const userLabel = userDisplayName(user);

  if (memberships.error) {
    return (
      <ResourceErrorAlert
        error={memberships.error}
        resourceLabel="group memberships"
        onRetry={() => void memberships.refetch()}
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
        trackBy="groupName"
        loading={memberships.isPending}
        loadingText="Loading group memberships"
        ariaLabels={{
          selectionGroupLabel: 'Items selection',
          itemSelectionLabel: (_selection, group) => `Select ${group.groupName}`,
          tableLabel: 'Group memberships',
        }}
        empty={
          <EmptyState
            title="No group memberships"
            description="This user doesn't belong to any group."
            action={<Button onClick={() => setIsAddModalOpen(true)}>Add user to group</Button>}
          />
        }
        header={
          <Header
            variant="h2"
            counter={`(${memberships.data?.length ?? 0})`}
            info={<InfoLink topic="Group memberships" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selectedGroup}
                  onClick={() => setRemovingGroup(selectedGroup ?? null)}
                >
                  Remove user from group
                </Button>
                <Button onClick={() => setIsAddModalOpen(true)}>Add user to group</Button>
              </SpaceBetween>
            }
          >
            Group memberships
          </Header>
        }
      />
      {isAddModalOpen && (
        <AddUserToGroupModal
          poolId={poolId}
          pick="group"
          fixedName={user.userName}
          fixedLabel={userLabel}
          options={groupOptions}
          optionsLoading={allGroups.isPending}
          onDismiss={() => setIsAddModalOpen(false)}
        />
      )}
      {removingGroup && (
        <RemoveFromGroupModal
          poolId={poolId}
          groupName={removingGroup.groupName}
          userName={user.userName}
          userLabel={userLabel}
          onDismiss={() => setRemovingGroup(null)}
          onRemoved={() => actions.setSelectedItems([])}
        />
      )}
    </>
  );
}
