import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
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
import { findSelectedRow } from '../selected-row';
import { DeleteIdentityPoolModal } from './DeleteIdentityPoolModal';
import type { IdentityPoolSummary } from './identity-pool-types';
import { identityPoolsPaths } from './identity-pools-paths';
import { useIdentityPools } from './identity-pools-queries';

const RESOURCE_LABEL = 'identity pools';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<IdentityPoolSummary>[] = [
  {
    id: 'name',
    header: 'Identity pool name',
    cell: (pool) => <RouterLink href={identityPoolsPaths.pool(pool.id)}>{pool.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  { id: 'id', header: 'Identity pool ID', cell: (pool) => pool.id, sortingField: 'id' },
];

function matchesPool(pool: IdentityPoolSummary, filteringText: string): boolean {
  const text = filteringText.trim().toLowerCase();
  return pool.name.toLowerCase().includes(text) || pool.id.toLowerCase().includes(text);
}

/** Built without a capture, after the user pools list. */
export function IdentityPoolListPage() {
  const { data: pools, error, isPending, isFetching, refetch } = useIdentityPools();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingPool, setDeletingPool] = useState<IdentityPoolSummary | null>(null);
  const openCreate = () => navigate(identityPoolsPaths.create);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(pools ?? [], {
      filtering: {
        filteringFunction: matchesPool,
        empty: (
          <EmptyState
            title="No identity pools"
            description="You don't have any identity pools in this Region."
            action={<Button onClick={openCreate}>Create identity pool</Button>}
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
    <>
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
          loadingText="Loading identity pools"
          enableKeyboardNavigation
          ariaLabels={{
            selectionGroupLabel: 'Items selection',
            itemSelectionLabel: (_selection, pool) => `Select ${pool.name}`,
            tableLabel: 'Identity pools',
          }}
          header={
            <Header
              variant="awsui-h1-sticky"
              counter={`(${pools?.length ?? 0})`}
              info={<InfoLink topic="Identity pools" />}
              description="View and configure your identity pools. Identity pools generate temporary AWS credentials for the users of your app, whether they've signed in or you haven't identified them yet."
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh identity pools"
                    loading={isFetching && !isPending}
                    onClick={() => void refetch()}
                  />
                  <Button
                    disabled={!selectedPool}
                    onClick={() => setDeletingPool(selectedPool ?? null)}
                  >
                    Delete
                  </Button>
                  <Button variant="primary" onClick={openCreate}>
                    Create identity pool
                  </Button>
                </SpaceBetween>
              }
            >
              Identity pools
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Search identity pools by name or ID"
              filteringAriaLabel="Search identity pools by name or ID"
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
        <DeleteIdentityPoolModal
          pool={deletingPool}
          onDismiss={() => setDeletingPool(null)}
          onDeleted={() => {
            setDeletingPool(null);
            actions.setSelectedItems([]);
          }}
        />
      )}
    </>
  );
}
