import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { USERS_TABLE_DESCRIPTION } from '../components/UserPickerTable';
import { formatTimeAgo } from '../iam-format';
import { iamPaths } from '../iam-paths';
import { useRemoveUsersFromGroup, useUsers } from '../iam-queries';
import { useProtectedReasons } from '../protected-entities/protected-entities';
import type { GroupSummary } from '../iam-types';
import { matchCountText } from '../../../utils/match-count';

const RESOURCE_LABEL = 'users';

interface MemberRow {
  userName: string;
  groupCount: number | null;
  createDate: string | null;
  lastUsedDate: string | null;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<MemberRow>[] = [
  {
    id: 'userName',
    header: 'User name',
    cell: (row) => <RouterLink href={iamPaths.user(row.userName)}>{row.userName}</RouterLink>,
    sortingField: 'userName',
    isRowHeader: true,
  },
  { id: 'groups', header: 'Groups', cell: (row) => row.groupCount ?? '-' },
  {
    id: 'lastActivity',
    header: 'Last activity',
    // The console writes "None" here, unlike the "-" of the Users list
    cell: (row) => (row.lastUsedDate ? formatTimeAgo(row.lastUsedDate) : 'None'),
  },
  {
    id: 'creationTime',
    header: 'Creation time',
    cell: (row) => formatTimeAgo(row.createDate),
    sortingField: 'createDate',
  },
];

interface RemoveUsersModalProps {
  groupName: string;
  userNames: string[];
  onDismiss: () => void;
  onRemoved: () => void;
}

/** Built without a capture: confirms "Remove" before the users leave the group. */
function RemoveUsersModal({ groupName, userNames, onDismiss, onRemoved }: RemoveUsersModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const removeUsers = useRemoveUsersFromGroup(groupName);

  function remove(): void {
    removeUsers.mutate(userNames, {
      onSuccess: ({ succeeded, failures }) => {
        if (succeeded.length > 0) {
          notify({
            type: 'success',
            content: `Removed ${succeeded.join(', ')} from ${groupName}.`,
          });
        }
        for (const { item, error } of failures) {
          reportError(error, `Failed to remove ${item} from ${groupName}`);
        }
        onRemoved();
      },
      onError: (error) => reportError(error, 'Failed to remove users'),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header="Remove users from group?"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={removeUsers.isPending} onClick={remove}>
              Remove
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Remove {userNames.join(', ')} from <b>{groupName}</b>? They lose the permissions of this
      group.
    </Modal>
  );
}

/** The "Users in this group" table of the user group Users tab. */
export function GroupUsersTab({ group }: { group: GroupSummary }) {
  const navigate = useNavigate();
  const users = useUsers();
  const protectedReasons = useProtectedReasons();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [isRemoveModalOpen, setIsRemoveModalOpen] = useState(false);
  const rows: MemberRow[] = group.userNames.map((userName) => {
    const user = users.data?.find((candidate) => candidate.userName === userName);
    return {
      userName,
      groupCount: user ? user.groupNames.length : null,
      createDate: user?.createDate ?? null,
      lastUsedDate: user?.passwordLastUsed ?? null,
    };
  });

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(rows, {
      filtering: {
        filteringFunction: (row, text) =>
          row.userName.toLowerCase().includes(text.trim().toLowerCase()),
        empty: (
          <EmptyState
            title="No resources"
            description="No users in this group."
            action={
              <Button onClick={() => navigate(iamPaths.addGroupUsers(group.groupName))}>
                Add users
              </Button>
            }
          />
        ),
        noMatch: <EmptyState title="No matches" description="We can't find a match." />,
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'userName' } } },
      selection: { trackBy: 'userName' },
    });
  const selected = collectionProps.selectedItems ?? [];
  const removeLockedReason = protectedReasons.users(selected.map((row) => row.userName));

  return (
    <>
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        selectionType="multi"
        trackBy="userName"
        variant="container"
        resizableColumns
        ariaLabels={{
          selectionGroupLabel: 'User selection',
          allItemsSelectionLabel: () => 'Select all users',
          itemSelectionLabel: (_selection, row) => `Select ${row.userName}`,
          tableLabel: 'Users in this group',
        }}
        header={
          <Header
            counter={`(${rows.length})`}
            description={USERS_TABLE_DESCRIPTION}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh displayed list of users"
                  loading={users.isFetching && !users.isPending}
                  onClick={() => void users.refetch()}
                />
                <Button
                  disabled={selected.length === 0 || removeLockedReason !== undefined}
                  disabledReason={removeLockedReason}
                  onClick={() => setIsRemoveModalOpen(true)}
                >
                  Remove
                </Button>
                <Button onClick={() => navigate(iamPaths.addGroupUsers(group.groupName))}>
                  Add users
                </Button>
              </SpaceBetween>
            }
          >
            Users in this group
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search"
            filteringAriaLabel="Search users in this group"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
      {isRemoveModalOpen && (
        <RemoveUsersModal
          groupName={group.groupName}
          userNames={selected.map((row) => row.userName)}
          onDismiss={() => setIsRemoveModalOpen(false)}
          onRemoved={() => actions.setSelectedItems([])}
        />
      )}
    </>
  );
}
