import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Popover from '@cloudscape-design/components/popover';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { formatAgeInDays, formatTimeAgo } from '../iam-format';
import { iamPaths } from '../iam-paths';
import { useUsers } from '../iam-queries';
import { useProtectedReasons } from '../protected-entities/protected-entities';
import type { UserSummary } from '../iam-types';
import { DeleteUsersModal } from './DeleteUsersModal';
import { matchCountText } from '../../../utils/match-count';

const RESOURCE_LABEL = 'users';
const USERS_DESCRIPTION =
  'An IAM user is an identity with long-term credentials that is used to interact with AWS ' +
  'in an account.';
const MILLISECONDS_PER_DAY = 86_400_000;
/** The console turns the key age amber from this age on (convention). */
const KEY_ROTATION_WARNING_DAYS = 90;

function GroupsCell({ user }: { user: UserSummary }) {
  const count = user.groupNames.length;
  if (count === 0) return <>0</>;
  return (
    <Popover
      triggerType="text"
      size="small"
      dismissButton={false}
      content={
        <SpaceBetween size="xxs">
          {user.groupNames.map((groupName) => (
            <RouterLink key={groupName} href={iamPaths.group(groupName)}>
              {groupName}
            </RouterLink>
          ))}
        </SpaceBetween>
      }
    >
      {count}
    </Popover>
  );
}

function AccessKeysCell({ user }: { user: UserSummary }) {
  if (user.accessKeys.length === 0) return <>{EMPTY_VALUE}</>;
  return (
    <>
      {user.accessKeys.map((key) => (
        <Box key={key.accessKeyId}>{`${key.status} - ${key.accessKeyId}`}</Box>
      ))}
    </>
  );
}

function oldestActiveKeyDate(user: UserSummary): string | null {
  const dates = user.accessKeys
    .filter((key) => key.status === 'Active' && key.createDate)
    .map((key) => key.createDate as string)
    .sort();
  return dates[0] ?? null;
}

function ActiveKeyAgeCell({ user }: { user: UserSummary }) {
  const createDate = oldestActiveKeyDate(user);
  if (!createDate) return <>{EMPTY_VALUE}</>;
  const ageInDays = (Date.now() - new Date(createDate).getTime()) / MILLISECONDS_PER_DAY;
  return (
    <StatusIndicator type={ageInDays < KEY_ROTATION_WARNING_DAYS ? 'success' : 'warning'}>
      {formatAgeInDays(createDate)}
    </StatusIndicator>
  );
}

/** Initial widths in pixels: the console lets the 14 columns scroll sideways rather than squeeze. */
const COLUMN_WIDTHS = {
  userName: 200,
  path: 90,
  groups: 100,
  lastActivity: 140,
  mfa: 90,
  passwordAge: 130,
  consoleLastSignIn: 170,
  accessKeyId: 270,
  activeKeyAge: 150,
  accessKeyLastUsed: 180,
  arn: 380,
  creationTime: 150,
  consoleAccess: 150,
  signingCerts: 130,
};

/** Columns the emulator has no data for show "-", as the console does for unused features. */
const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<UserSummary>[] = [
  {
    id: 'userName',
    width: COLUMN_WIDTHS.userName,
    header: 'User name',
    cell: (user) => <RouterLink href={iamPaths.user(user.userName)}>{user.userName}</RouterLink>,
    sortingField: 'userName',
    isRowHeader: true,
  },
  {
    id: 'path',
    width: COLUMN_WIDTHS.path,
    header: 'Path',
    cell: (user) => user.path,
    sortingField: 'path',
  },
  {
    id: 'groups',
    width: COLUMN_WIDTHS.groups,
    header: 'Groups',
    cell: (user) => <GroupsCell user={user} />,
  },
  {
    id: 'lastActivity',
    width: COLUMN_WIDTHS.lastActivity,
    header: 'Last activity',
    cell: (user) => formatTimeAgo(user.passwordLastUsed),
  },
  {
    id: 'mfa',
    width: COLUMN_WIDTHS.mfa,
    header: 'MFA',
    cell: (user) => formatCounts(user.mfaDeviceTypes),
  },
  {
    id: 'passwordAge',
    width: COLUMN_WIDTHS.passwordAge,
    header: 'Password age',
    cell: () => EMPTY_VALUE,
  },
  {
    id: 'consoleLastSignIn',
    width: COLUMN_WIDTHS.consoleLastSignIn,
    header: 'Console last sign-in',
    cell: () => EMPTY_VALUE,
  },
  {
    id: 'accessKeyId',
    width: COLUMN_WIDTHS.accessKeyId,
    header: 'Access key ID',
    cell: (user) => <AccessKeysCell user={user} />,
  },
  {
    id: 'activeKeyAge',
    width: COLUMN_WIDTHS.activeKeyAge,
    header: 'Active key age',
    cell: (user) => <ActiveKeyAgeCell user={user} />,
  },
  {
    id: 'accessKeyLastUsed',
    width: COLUMN_WIDTHS.accessKeyLastUsed,
    header: 'Access key last used',
    cell: () => EMPTY_VALUE,
  },
  { id: 'arn', width: COLUMN_WIDTHS.arn, header: 'ARN', cell: (user) => user.arn },
  {
    id: 'creationTime',
    width: COLUMN_WIDTHS.creationTime,
    header: 'Creation time',
    cell: (user) => formatTimeAgo(user.createDate),
    sortingField: 'createDate',
  },
  {
    id: 'consoleAccess',
    width: COLUMN_WIDTHS.consoleAccess,
    header: 'Console access',
    cell: (user) => (user.consoleAccess ? 'Enabled' : 'Disabled'),
  },
  {
    id: 'signingCerts',
    width: COLUMN_WIDTHS.signingCerts,
    header: 'Signing certs',
    cell: (user) => formatCounts(user.signingCertificateStatuses),
  },
];

/** "Virtual (1)", "Active (1), Inactive (1)" and the like; "-" when the user has none. */
function formatCounts(values: string[]): string {
  if (values.length === 0) return EMPTY_VALUE;
  return [...new Set(values)]
    .map((value) => `${value} (${values.filter((candidate) => candidate === value).length})`)
    .join(', ');
}

function matchesUser(user: UserSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [user.userName, user.arn, ...user.groupNames].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

export function UserListPage() {
  const { data: users, error, isPending, isFetching, refetch } = useUsers();
  const navigate = useNavigate();
  const protectedReasons = useProtectedReasons();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list drops before the dialog reports success
  const [deletingUsers, setDeletingUsers] = useState<readonly UserSummary[]>([]);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(users ?? [], {
      filtering: {
        filteringFunction: matchesUser,
        empty: (
          <EmptyState
            title="No resources"
            description="No users to display."
            action={<Button onClick={() => navigate(iamPaths.createUser)}>Create user</Button>}
          />
        ),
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
      selection: { trackBy: 'userName' },
    });

  const selectedUsers = collectionProps.selectedItems ?? [];
  const deleteLockedReason = protectedReasons.users(selectedUsers.map((user) => user.userName));
  const totalCount = users?.length ?? 0;

  return (
    <SpaceBetween size="m">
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
        columnDefinitions={COLUMN_DEFINITIONS}
        variant="full-page"
        stickyHeader
        resizableColumns
        selectionType="multi"
        trackBy="userName"
        loading={isPending}
        loadingText="Loading users"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'User selection',
          allItemsSelectionLabel: () => 'Select all users',
          itemSelectionLabel: (_selection, user) => `Select ${user.userName}`,
          tableLabel: 'IAM users',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={
              selectedUsers.length > 0
                ? `(${selectedUsers.length}/${totalCount})`
                : `(${totalCount})`
            }
            info={<InfoLink topic="IAM users" />}
            description={USERS_DESCRIPTION}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh users list"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={selectedUsers.length === 0 || deleteLockedReason !== undefined}
                  disabledReason={deleteLockedReason}
                  onClick={() => setDeletingUsers(selectedUsers)}
                >
                  Delete user
                </Button>
                <Button variant="primary" onClick={() => navigate(iamPaths.createUser)}>
                  Create user
                </Button>
              </SpaceBetween>
            }
          >
            IAM users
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
      {deletingUsers.length > 0 && (
        <DeleteUsersModal
          users={[...deletingUsers]}
          onDismiss={() => setDeletingUsers([])}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
