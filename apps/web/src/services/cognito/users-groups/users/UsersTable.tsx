import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { ConfirmationStatus } from '../components/ConfirmationStatus';
import { useDebouncedValue } from '../components/use-debounced-value';
import { UserStatusIndicator } from '../components/UserStatusIndicator';
import { formatValue, formatVerified } from '../user-format';
import { usersGroupsPaths } from '../users-groups-paths';
import { useUsers } from '../users-groups-queries';
import type { CognitoUser, UserFilterProperty } from '../users-groups-types';
import { DeleteUserModal } from './DeleteUserModal';
import { matchCountText } from '../../../../utils/match-count';
import { findSelectedRow } from '../../selected-row';

const RESOURCE_LABEL = 'users';
const SEARCH_DEBOUNCE_MS = 300;
const USERS_DESCRIPTION =
  'View, edit, and create users in your user pool. Users that are enabled and confirmed can ' +
  'sign in to your user pool.';

type PropertyOption = SelectProps.Option & { value: UserFilterProperty };

const DEFAULT_PROPERTY_OPTION: PropertyOption = { value: 'username', label: 'User name' };
/** The attributes ListUsers filters by (built without a capture of the option list). */
const PROPERTY_OPTIONS: readonly PropertyOption[] = [
  DEFAULT_PROPERTY_OPTION,
  { value: 'email', label: 'Email address' },
  { value: 'phone_number', label: 'Phone number' },
  { value: 'name', label: 'Name' },
  { value: 'given_name', label: 'Given name' },
  { value: 'family_name', label: 'Family name' },
  { value: 'preferred_username', label: 'Preferred user name' },
  { value: 'sub', label: 'User ID (Sub)' },
  { value: 'status', label: 'Status' },
  { value: 'cognito:user_status', label: 'Confirmation status' },
];

// Starting widths that fit all five columns beside the open side navigation
const NAME_COLUMN_WIDTH = 260;
const FLAG_COLUMN_WIDTH = 140;
const CONFIRMATION_COLUMN_WIDTH = 200;

function columnDefinitions(poolId: string): TableProps.ColumnDefinition<CognitoUser>[] {
  return [
    {
      id: 'userName',
      header: 'User name',
      cell: (user) => (
        <RouterLink href={usersGroupsPaths.user(poolId, user.userName)}>{user.userName}</RouterLink>
      ),
      isRowHeader: true,
      width: NAME_COLUMN_WIDTH,
    },
    {
      id: 'email',
      header: 'Email address',
      cell: (user) => formatValue(user.email),
      width: NAME_COLUMN_WIDTH,
    },
    {
      id: 'emailVerified',
      header: 'Email verified',
      cell: (user) => formatVerified(user.email, user.emailVerified),
      width: FLAG_COLUMN_WIDTH,
    },
    {
      id: 'confirmationStatus',
      header: 'Confirmation status',
      cell: (user) => <ConfirmationStatus status={user.userStatus} />,
      width: CONFIRMATION_COLUMN_WIDTH,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (user) => <UserStatusIndicator enabled={user.enabled} />,
      width: FLAG_COLUMN_WIDTH,
    },
  ];
}

/** The "Users" table: a server-side search by one attribute, with client-side pages. */
export function UsersTable({ poolId }: { poolId: string }) {
  const navigate = useNavigate();
  const [propertyOption, setPropertyOption] = useState(DEFAULT_PROPERTY_OPTION);
  const [searchText, setSearchText] = useState('');
  const debouncedSearch = useDebouncedValue(searchText, SEARCH_DEBOUNCE_MS);
  const property = propertyOption.value;
  const users = useUsers(poolId, { property, value: debouncedSearch });
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [userToDelete, setUserToDelete] = useState<CognitoUser | null>(null);
  const isSearching = debouncedSearch.trim() !== '';
  const createUserPath = usersGroupsPaths.createUser(poolId);

  const { items, actions, collectionProps, paginationProps } = useCollection(users.data ?? [], {
    pagination: { pageSize },
    selection: { trackBy: 'userName' },
  });
  const selectedUser = findSelectedRow(users.data, collectionProps.selectedItems, 'userName');
  const userCount = users.data?.length ?? 0;

  const emptyState = isSearching ? (
    <EmptyState
      title="No matches"
      description="No users match the search."
      action={<Button onClick={() => setSearchText('')}>Clear search</Button>}
    />
  ) : (
    <EmptyState
      title="No users"
      description="This user pool has no users."
      action={<Button onClick={() => navigate(createUserPath)}>Create user</Button>}
    />
  );

  return (
    <SpaceBetween size="m">
      {users.error && (
        <ResourceErrorAlert
          error={users.error}
          resourceLabel={RESOURCE_LABEL}
          onRetry={() => void users.refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions(poolId)}
        variant="container"
        resizableColumns
        selectionType="single"
        trackBy="userName"
        loading={users.isPending}
        loadingText="Loading users"
        empty={emptyState}
        ariaLabels={{
          selectionGroupLabel: 'Items selection',
          itemSelectionLabel: (_selection, user) => `Select ${user.userName}`,
          tableLabel: 'Users',
        }}
        header={
          <Header
            variant="h2"
            counter={`(${userCount})`}
            info={<InfoLink topic="Users" />}
            description={USERS_DESCRIPTION}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh users"
                  loading={users.isFetching && !users.isPending}
                  onClick={() => void users.refetch()}
                />
                <Button
                  disabled={!selectedUser}
                  onClick={() => setUserToDelete(selectedUser ?? null)}
                >
                  Delete user
                </Button>
                <Button onClick={() => navigate(createUserPath)}>Create user</Button>
              </SpaceBetween>
            }
          >
            Users
          </Header>
        }
        filter={
          <Grid
            gridDefinition={[
              { colspan: { default: 12, s: 4 } },
              { colspan: { default: 12, s: 8 } },
            ]}
          >
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <Box variant="span">Property:</Box>
              <Select
                selectedOption={propertyOption}
                options={PROPERTY_OPTIONS}
                ariaLabel="Property"
                onChange={({ detail }) =>
                  setPropertyOption(
                    PROPERTY_OPTIONS.find(
                      (option) => option.value === detail.selectedOption.value,
                    ) ?? DEFAULT_PROPERTY_OPTION,
                  )
                }
              />
            </SpaceBetween>
            <TextFilter
              filteringText={searchText}
              filteringPlaceholder="Search users by attribute"
              filteringAriaLabel="Search users by attribute"
              countText={isSearching ? matchCountText(userCount) : undefined}
              onChange={({ detail }) => setSearchText(detail.filteringText)}
            />
          </Grid>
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
      {userToDelete && (
        <DeleteUserModal
          poolId={poolId}
          user={userToDelete}
          onDismiss={() => setUserToDelete(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
