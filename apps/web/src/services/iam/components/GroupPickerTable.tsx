import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { formatDateWithAge } from '../iam-format';
import { iamPaths } from '../iam-paths';
import { useGroups } from '../iam-queries';
import type { GroupSummary } from '../iam-types';
import { matchCountText } from '../../../utils/match-count';

const RESOURCE_LABEL = 'user groups';

function AttachedPolicies({ group }: { group: GroupSummary }) {
  if (group.attachedPolicies.length === 0) return <>{EMPTY_VALUE}</>;
  return (
    <>
      {group.attachedPolicies.map((policy) => (
        <Box key={policy.policyArn}>
          <RouterLink href={iamPaths.policy(policy.policyArn)}>{policy.policyName}</RouterLink>
        </Box>
      ))}
    </>
  );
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
    id: 'attachedPolicies',
    header: 'Attached policies',
    cell: (group) => <AttachedPolicies group={group} />,
  },
  {
    id: 'created',
    header: 'Created',
    cell: (group) => formatDateWithAge(group.createDate),
    sortingField: 'createDate',
  },
];

function matchesGroup(group: GroupSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [group.groupName, ...group.attachedPolicies.map((policy) => policy.policyName)].some(
    (field) => field.toLowerCase().includes(searchText),
  );
}

interface GroupPickerTableProps {
  title: string;
  selectedNames: readonly string[];
  onSelectionChange: (groupNames: string[]) => void;
  /** Groups the user is already in, which the table leaves out. */
  excludedNames?: readonly string[];
}

/** The "User groups" table of Create user and "Add user to groups", multi-select. */
export function GroupPickerTable({
  title,
  selectedNames,
  onSelectionChange,
  excludedNames = [],
}: GroupPickerTableProps) {
  const navigate = useNavigate();
  const { data: groups, error, isPending, isFetching, refetch } = useGroups();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const offeredGroups = (groups ?? []).filter((group) => !excludedNames.includes(group.groupName));

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(offeredGroups, {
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
    });

  const selectedItems = offeredGroups.filter((group) => selectedNames.includes(group.groupName));
  const counter =
    selectedItems.length > 0
      ? `(${selectedItems.length}/${offeredGroups.length})`
      : `(${offeredGroups.length})`;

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
        columnDefinitions={COLUMN_DEFINITIONS}
        selectionType="multi"
        selectedItems={selectedItems}
        onSelectionChange={({ detail }) =>
          onSelectionChange(detail.selectedItems.map((group) => group.groupName))
        }
        trackBy="groupName"
        variant="container"
        resizableColumns
        loading={isPending}
        loadingText="Loading user groups"
        ariaLabels={{
          selectionGroupLabel: 'Group selection',
          allItemsSelectionLabel: () => 'Select all user groups',
          itemSelectionLabel: (_selection, group) => `Select ${group.groupName}`,
          tableLabel: title,
        }}
        header={
          <Header
            counter={counter}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh user groups"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button onClick={() => navigate(iamPaths.createGroup)}>Create group</Button>
              </SpaceBetween>
            }
          >
            {title}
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
    </SpaceBetween>
  );
}
