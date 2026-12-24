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
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { ecsPaths } from '../ecs-paths';
import {
  formatContainerInsights,
  formatDefaultStrategy,
  formatTaskCounts,
} from './clusters-format';
import { useClusters } from './clusters-queries';
import type { ClusterSummary } from './clusters-types';
import { LastUpdated } from '../LastUpdated';
import { matchCountText } from '../../../utils/match-count';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ClusterSummary>[] = [
  {
    id: 'cluster',
    header: 'Cluster',
    cell: (cluster) => (
      <RouterLink href={ecsPaths.cluster(cluster.clusterName)}>{cluster.clusterName}</RouterLink>
    ),
    sortingField: 'clusterName',
    isRowHeader: true,
    width: 300,
  },
  {
    id: 'services',
    header: 'Services',
    cell: (cluster) => cluster.activeServicesCount,
    sortingField: 'activeServicesCount',
    width: 310,
  },
  {
    id: 'tasks',
    header: 'Tasks',
    cell: (cluster) => formatTaskCounts(cluster.pendingTasksCount, cluster.runningTasksCount),
    sortingField: 'runningTasksCount',
    width: 310,
  },
  {
    id: 'containerInstances',
    header: 'Container instances',
    cell: (cluster) =>
      cluster.registeredContainerInstancesCount > 0
        ? `${cluster.registeredContainerInstancesCount} EC2`
        : EMPTY_VALUE,
    sortingField: 'registeredContainerInstancesCount',
    width: 200,
  },
  {
    id: 'monitoring',
    header: 'CloudWatch monitoring',
    cell: (cluster) => formatContainerInsights(cluster.containerInsights),
    sortingComparator: (first, second) =>
      formatContainerInsights(first.containerInsights).localeCompare(
        formatContainerInsights(second.containerInsights),
      ),
    width: 250,
  },
  {
    id: 'strategy',
    header: 'Capacity provider strategy',
    cell: (cluster) => formatDefaultStrategy(cluster.defaultCapacityProviderStrategy),
  },
];

function matchesCluster(cluster: ClusterSummary, filteringText: string): boolean {
  return cluster.clusterName.toLowerCase().includes(filteringText.trim().toLowerCase());
}

/** The Clusters page as captured: no row selection, only "Create cluster". */
export function ClustersListPage() {
  const { data: clusters, error, isPending, isFetching, dataUpdatedAt, refetch } = useClusters();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const createButton = (
    <Button variant="primary" onClick={() => navigate(ecsPaths.createCluster)}>
      Create cluster
    </Button>
  );

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(clusters ?? [], {
      filtering: {
        filteringFunction: matchesCluster,
        // Captured: no description line under "No clusters"
        empty: (
          <Box textAlign="center" color="inherit" padding={{ vertical: 'm' }}>
            <SpaceBetween size="xs">
              <Box variant="strong" color="inherit">
                No clusters
              </Box>
              {createButton}
            </SpaceBetween>
          </Box>
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No clusters match the search."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      // Captured: sorted by Tasks, descending, by default
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'runningTasksCount' }, isDescending: true },
      },
    });

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="clusters" onRetry={() => void refetch()} />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        variant="full-page"
        stickyHeader
        resizableColumns
        loading={isPending}
        loadingText="Loading clusters"
        enableKeyboardNavigation
        ariaLabels={{ tableLabel: 'Clusters' }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={`(${clusters?.length ?? 0})`}
            info={<InfoLink topic="Clusters" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs" alignItems="center">
                <LastUpdated updatedAt={dataUpdatedAt} />
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh clusters"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                {createButton}
              </SpaceBetween>
            }
          >
            Clusters
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search clusters"
            filteringAriaLabel="Search clusters"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: 'Next page',
              previousPageLabel: 'Previous page',
              pageLabel: (pageNumber) => `Page ${pageNumber} of all pages`,
            }}
          />
        }
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="clusters"
            onPageSizeChange={setPageSize}
          />
        }
      />
    </SpaceBetween>
  );
}
