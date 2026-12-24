import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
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
import { formatTimeAgo } from '../iam-format';
import { iamPaths } from '../iam-paths';
import { useGroups } from '../iam-queries';
import type { GroupSummary } from '../iam-types';
import { useProtectedReasons } from '../protected-entities/protected-entities';
import { DeleteGroupsModal } from './DeleteGroupsModal';
import { matchCountText } from '../../../utils/match-count';

const RESOURCE_LABEL = 'user groups';
const GROUPS_DESCRIPTION =
  'A user group is a collection of IAM users. Use groups to specify permissions for a ' +
  'collection of users.';

export function hasPermissions(group: GroupSummary): boolean {
  return group.attachedPolicies.length > 0 || group.inlinePolicyNames.length > 0;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<GroupSummary>[] = [
  {
    id: 'groupName',
    header: 'Group name',
    cell: (group) => (
      <RouterLink href={iamPaths.group(group.groupName)}>{group.groupName}</RouterLink>
    ),
    sortingField: 'groupName',
    isRowHeader: true,
  },
  { id: 'users', header: 'Users', cell: (group) => group.userNames.length },
  {
    id: 'permissions',
    header: 'Permissions',
    cell: (group) =>
      hasPermissions(group) ? (
        <StatusIndicator type="success">Defined</StatusIndicator>
      ) : (
        <StatusIndicator type="warning">Not defined</StatusIndicator>
      ),
  },
  {
    id: 'creationTime',
    header: 'Creation time',
    cell: (group) => formatTimeAgo(group.createDate),
    sortingField: 'createDate',
  },
];

function matchesGroup(group: GroupSummary, filteringText: string): boolean {
  return group.groupName.toLowerCase().includes(filteringText.trim().toLowerCase());
}

export function GroupListPage() {
  const { data: groups, error, isPending, isFetching, refetch } = useGroups();
  const navigate = useNavigate();
  const protectedReasons = useProtectedReasons();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list drops before the dialog reports success
  const [deletingGroups, setDeletingGroups] = useState<readonly GroupSummary[]>([]);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(groups ?? [], {
      filtering: {
        filteringFunction: matchesGroup,
        empty: (
          <EmptyState
            title="No resources"
            description="No user groups to display."
            action={<Button onClick={() => navigate(iamPaths.createGroup)}>Create group</Button>}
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
      sorting: { defaultState: { sortingColumn: { sortingField: 'groupName' } } },
      selection: { trackBy: 'groupName' },
    });

  const selectedGroups = collectionProps.selectedItems ?? [];
  const deleteLockedReason = protectedReasons.groups(
    selectedGroups.map((group) => group.groupName),
  );
  const totalCount = groups?.length ?? 0;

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
        trackBy="groupName"
        loading={isPending}
        loadingText="Loading user groups"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Group selection',
          allItemsSelectionLabel: () => 'Select all user groups',
          itemSelectionLabel: (_selection, group) => `Select ${group.groupName}`,
          tableLabel: 'IAM user groups',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={
              selectedGroups.length > 0
                ? `(${selectedGroups.length}/${totalCount})`
                : `(${totalCount})`
            }
            info={<InfoLink topic="IAM user groups" />}
            description={GROUPS_DESCRIPTION}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh user groups"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={selectedGroups.length === 0 || deleteLockedReason !== undefined}
                  disabledReason={deleteLockedReason}
                  onClick={() => setDeletingGroups(selectedGroups)}
                >
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(iamPaths.createGroup)}>
                  Create group
                </Button>
              </SpaceBetween>
            }
          >
            IAM user groups
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search"
            filteringAriaLabel="Search user groups"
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
      {deletingGroups.length > 0 && (
        <DeleteGroupsModal
          groupNames={deletingGroups.map((group) => group.groupName)}
          onDismiss={() => setDeletingGroups([])}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
