import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Popover from '@cloudscape-design/components/popover';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { matchCountText } from '../../../utils/match-count';
import { formatCognitoTimeAgo } from '../cognito-format';
import { cognitoPaths } from '../cognito-paths';
import type { UserPoolSummary } from '../cognito-types';
import { regionName as nameOfRegion } from '../../secretsmanager/replica-regions';
import { findSelectedRow } from '../selected-row';
import { DeleteUserPoolModal } from './DeleteUserPoolModal';
import { useUserPools } from './pools-queries';
import { UserPoolsTabs } from './UserPoolsTabs';

const RESOURCE_LABEL = 'user pools';
const DESCRIPTION =
  'View and configure your user pools. User pools are directories of federated and local user ' +
  'profiles. They provide authentication options for your users.';

function PoolRegions({ regionNames }: { regionNames: string[] }) {
  if (regionNames.length < 2) return 'Single-Region';
  return (
    <Popover
      header="Regions"
      content={regionNames.map((regionName) => (
        <div key={regionName}>{nameOfRegion(regionName)}</div>
      ))}
    >
      Multi-Region
    </Popover>
  );
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<UserPoolSummary>[] = [
  {
    id: 'name',
    header: 'User pool name',
    cell: (pool) => (
      <RouterLink href={cognitoPaths.section(pool.id, 'overview')}>{pool.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  { id: 'id', header: 'User pool ID', cell: (pool) => pool.id, sortingField: 'id' },
  {
    id: 'regions',
    header: 'Regions',
    cell: ({ replicaRegions }) => <PoolRegions regionNames={replicaRegions} />,
    sortingComparator: (a, b) => a.replicaRegions.length - b.replicaRegions.length,
  },
  {
    id: 'creationDate',
    header: 'Created time',
    cell: (pool) => formatCognitoTimeAgo(pool.creationDate),
    sortingField: 'creationDate',
  },
  {
    id: 'lastModifiedDate',
    header: 'Last updated time',
    cell: (pool) => formatCognitoTimeAgo(pool.lastModifiedDate),
    sortingField: 'lastModifiedDate',
  },
];

function matchesPool(pool: UserPoolSummary, filteringText: string): boolean {
  const text = filteringText.trim().toLowerCase();
  return pool.name.toLowerCase().includes(text) || pool.id.toLowerCase().includes(text);
}

export function UserPoolListPage() {
  const { data: pools, error, isPending, isFetching, refetch } = useUserPools();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingPool, setDeletingPool] = useState<UserPoolSummary | null>(null);
  const createButton = (
    <Button onClick={() => navigate(cognitoPaths.setUpApplication)}>Create user pool</Button>
  );

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(pools ?? [], {
      filtering: {
        filteringFunction: matchesPool,
        empty: (
          <EmptyState
            title="No user pools"
            description="You don't have any user pools in this Region."
            action={createButton}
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
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'id', keepSelection: true },
    });

  const selectedPool = findSelectedRow(pools, collectionProps.selectedItems, 'id');

  return (
    <UserPoolsTabs activeTabId="user-pools">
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
          selectionType="single"
          trackBy="id"
          loading={isPending}
          loadingText="Loading user pools"
          enableKeyboardNavigation
          ariaLabels={{
            selectionGroupLabel: 'Items selection',
            itemSelectionLabel: (_selection, pool) => `Select ${pool.name}`,
            tableLabel: 'User pools',
          }}
          header={
            <Header
              variant="awsui-h1-sticky"
              counter={`(${pools?.length ?? 0})`}
              info={<InfoLink topic="User pools" />}
              description={DESCRIPTION}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh user pools"
                    loading={isFetching && !isPending}
                    onClick={() => void refetch()}
                  />
                  <Button
                    disabled={!selectedPool}
                    onClick={() => setDeletingPool(selectedPool ?? null)}
                  >
                    Delete
                  </Button>
                  <Button variant="primary" onClick={() => navigate(cognitoPaths.setUpApplication)}>
                    Create user pool
                  </Button>
                </SpaceBetween>
              }
            >
              User pools
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Search user pools by name or ID"
              filteringAriaLabel="Search user pools by name or ID"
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
      {deletingPool && (
        <DeleteUserPoolModal
          pool={deletingPool}
          onDismiss={() => setDeletingPool(null)}
          onDeleted={() => {
            setDeletingPool(null);
            actions.setSelectedItems([]);
          }}
        />
      )}
    </UserPoolsTabs>
  );
}
