import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { formatCognitoTimeAgo } from '../../cognito-format';
import { findSelectedRow } from '../../selected-row';
import { formatValue } from '../user-format';
import { usersGroupsPaths } from '../users-groups-paths';
import { useGroups } from '../users-groups-queries';
import type { CognitoGroup } from '../users-groups-types';
import { DeleteGroupModal } from './DeleteGroupModal';
import { matchCountText } from '../../../../utils/match-count';

const RESOURCE_LABEL = 'groups';
const GROUPS_DESCRIPTION =
  'Configure groups and add users. Groups can be used to add permissions to the access token ' +
  'for multiple users.';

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
      sortingField: 'groupName',
      isRowHeader: true,
    },
    { id: 'description', header: 'Description', cell: (group) => formatValue(group.description) },
    { id: 'precedence', header: 'Precedence', cell: (group) => formatValue(group.precedence) },
    {
      id: 'creationDate',
      header: 'Created time',
      cell: (group) => formatCognitoTimeAgo(group.creationDate),
      sortingField: 'creationDate',
    },
  ];
}

function matchesGroup(group: CognitoGroup, filteringText: string): boolean {
  const text = filteringText.trim().toLowerCase();
  return (
    group.groupName.toLowerCase().includes(text) ||
    (group.description ?? '').toLowerCase().includes(text)
  );
}

/** The pool's "Groups" page. The console has no refresh button here. */
export function GroupsPage() {
  const { poolId = '' } = useParams();
  const navigate = useNavigate();
  const groups = useGroups(poolId);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [groupToDelete, setGroupToDelete] = useState<string | null>(null);
  const createGroupPath = usersGroupsPaths.createGroup(poolId);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(groups.data ?? [], {
      filtering: {
        filteringFunction: matchesGroup,
        empty: (
          <EmptyState
            title="No groups found"
            description="This user pool has no groups."
            action={<Button onClick={() => navigate(createGroupPath)}>Create group</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No groups match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'groupName' } } },
      selection: { trackBy: 'groupName' },
    });
  const selectedGroup = findSelectedRow(groups.data, collectionProps.selectedItems, 'groupName');

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Groups" />}>
          Groups
        </Header>
      }
    >
      <SpaceBetween size="m">
        {groups.error && (
          <ResourceErrorAlert
            error={groups.error}
            resourceLabel={RESOURCE_LABEL}
            onRetry={() => void groups.refetch()}
          />
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={columnDefinitions(poolId)}
          variant="container"
          resizableColumns
          selectionType="single"
          trackBy="groupName"
          loading={groups.isPending}
          loadingText="Loading groups"
          ariaLabels={{
            selectionGroupLabel: 'Items selection',
            itemSelectionLabel: (_selection, group) => `Select ${group.groupName}`,
            tableLabel: 'Groups',
          }}
          header={
            <Header
              variant="h2"
              counter={`(${groups.data?.length ?? 0})`}
              info={<InfoLink topic="Groups" />}
              description={GROUPS_DESCRIPTION}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    disabled={!selectedGroup}
                    onClick={() => setGroupToDelete(selectedGroup?.groupName ?? null)}
                  >
                    Delete
                  </Button>
                  <Button variant="primary" onClick={() => navigate(createGroupPath)}>
                    Create group
                  </Button>
                </SpaceBetween>
              }
            >
              Groups
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Filter groups by name and description"
              filteringAriaLabel="Filter groups by name and description"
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
      {groupToDelete && (
        <DeleteGroupModal
          poolId={poolId}
          groupName={groupToDelete}
          onDismiss={() => setGroupToDelete(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </ContentLayout>
  );
}
