import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { type ReactNode, useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { formatTimeAgo } from '../iam-format';
import { iamPaths } from '../iam-paths';
import { useUsers } from '../iam-queries';
import type { UserSummary } from '../iam-types';
import { LockedName } from '../protected-entities/LockedName';
import { matchCountText } from '../../../utils/match-count';

const RESOURCE_LABEL = 'users';
export const USERS_TABLE_DESCRIPTION =
  'An IAM user is an entity that you create in AWS to represent the person or application that ' +
  'uses it to interact with AWS.';

type DisabledReasonOf = (userName: string) => string | undefined;

const buildColumns = (
  disabledReasonOf: DisabledReasonOf,
): TableProps.ColumnDefinition<UserSummary>[] => [
  {
    id: 'userName',
    header: 'User name',
    cell: (user) => (
      <LockedName reason={disabledReasonOf(user.userName)}>
        <RouterLink href={iamPaths.user(user.userName)}>{user.userName}</RouterLink>
      </LockedName>
    ),
    sortingField: 'userName',
    isRowHeader: true,
  },
  { id: 'groups', header: 'Groups', cell: (user) => user.groupNames.length },
  {
    id: 'lastActivity',
    header: 'Last activity',
    cell: (user) => formatTimeAgo(user.passwordLastUsed),
  },
  {
    id: 'creationTime',
    header: 'Creation time',
    cell: (user) => formatTimeAgo(user.createDate),
    sortingField: 'createDate',
  },
];

function matchesUser(user: UserSummary, filteringText: string): boolean {
  return user.userName.toLowerCase().includes(filteringText.trim().toLowerCase());
}

interface UserPickerTableProps {
  /** Table heading, for example "Other users". */
  title: ReactNode;
  selectedNames: readonly string[];
  onSelectionChange: (userNames: string[]) => void;
  /** Members already in the group, which the table leaves out. */
  excludedNames?: readonly string[];
  /** "single" for Create user's "Copy permissions", which copies from one user. */
  selectionType?: 'single' | 'multi';
  /** Replaces the users table description. */
  description?: string;
  /** Why a user can't be chosen, for example Playground's own user when adding to a group. */
  disabledReasonOf?: DisabledReasonOf;
}

const NO_DISABLED_USERS: DisabledReasonOf = () => undefined;

/** Users table of Create user group, "Add users" and "Copy permissions" (User name | ...). */
export function UserPickerTable({
  title,
  selectedNames,
  onSelectionChange,
  excludedNames = [],
  selectionType = 'multi',
  description = USERS_TABLE_DESCRIPTION,
  disabledReasonOf = NO_DISABLED_USERS,
}: UserPickerTableProps) {
  const { data: users, error, isPending, isFetching, refetch } = useUsers();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const offeredUsers = (users ?? []).filter((user) => !excludedNames.includes(user.userName));

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(offeredUsers, {
      filtering: {
        filteringFunction: matchesUser,
        empty: <EmptyState title="No resources" description="No users to display." />,
        noMatch: (
          <EmptyState
            title="No matches"
            description="We can't find a match."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'userName' } } },
    });

  const selectedItems = offeredUsers.filter(
    (user) =>
      selectedNames.includes(user.userName) && disabledReasonOf(user.userName) === undefined,
  );
  const counter =
    selectedItems.length > 0
      ? `(${selectedItems.length}/${offeredUsers.length})`
      : `(${offeredUsers.length})`;

  return (
    <SpaceBetween size="s">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel={RESOURCE_LABEL}
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={buildColumns(disabledReasonOf)}
        selectionType={selectionType}
        isItemDisabled={(user) => disabledReasonOf(user.userName) !== undefined}
        selectedItems={selectedItems}
        onSelectionChange={({ detail }) =>
          onSelectionChange(detail.selectedItems.map((user) => user.userName))
        }
        trackBy="userName"
        variant="container"
        resizableColumns
        loading={isPending}
        loadingText="Loading users"
        ariaLabels={{
          selectionGroupLabel: 'User selection',
          allItemsSelectionLabel: () => 'Select all users',
          itemSelectionLabel: (_selection, user) => `Select ${user.userName}`,
          tableLabel: 'Users',
        }}
        header={
          <Header
            counter={counter}
            info={<InfoLink topic="Users" />}
            description={description}
            actions={
              <Button
                iconName="refresh"
                ariaLabel="Refresh displayed list of users"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
            }
          >
            {title}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search"
            filteringAriaLabel="Search users"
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
    </SpaceBetween>
  );
}
