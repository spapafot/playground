import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { cloudwatchPaths } from '../cloudwatch-paths';
import { formatUtcDateTime } from '../metrics/metrics-format';
import { CreateDashboardModal } from './CreateDashboardModal';
import {
  replaceFavoriteDashboard,
  useFavoriteDashboards,
  type FavoriteDashboards,
} from './dashboard-favorites';
import type { DashboardSummary } from './dashboards-api';
import { useDashboards } from './dashboards-queries';
import { DeleteDashboardsModal } from './DeleteDashboardsModal';
import { matchCountText } from '../../../utils/match-count';

const RESOURCE_LABEL = 'dashboards';
const DASHBOARDS_DOCS_URL =
  'https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Dashboards.html';

function dashboardColumns(
  favorites: FavoriteDashboards,
): TableProps.ColumnDefinition<DashboardSummary>[] {
  return [
    {
      id: 'name',
      header: 'Name',
      cell: (dashboard) => (
        <RouterLink href={cloudwatchPaths.dashboard(dashboard.name)}>{dashboard.name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'favorite',
      header: 'Favorite',
      cell: (dashboard) => {
        const isFavorite = favorites.isFavorite(dashboard.name);
        return (
          <Button
            variant="inline-icon"
            iconName={isFavorite ? 'star-filled' : 'star'}
            ariaLabel={
              isFavorite
                ? `Remove ${dashboard.name} from favorites`
                : `Add ${dashboard.name} to favorites`
            }
            onClick={() => favorites.toggle(dashboard.name)}
          />
        );
      },
      sortingComparator: (first, second) =>
        Number(favorites.isFavorite(second.name)) - Number(favorites.isFavorite(first.name)),
    },
    {
      id: 'lastModified',
      header: 'Last update (UTC)',
      cell: (dashboard) => formatUtcDateTime(dashboard.lastModified),
      sortingField: 'lastModified',
    },
  ];
}

/**
 * The Custom Dashboards tab (capture 12). The console's Sharing column and "Share dashboard"
 * are left out: sharing needs a public console URL that a local emulator cannot serve.
 */
export function CustomDashboardsTable() {
  const { data: dashboards, error, isPending, refetch } = useDashboards();
  const favorites = useFavoriteDashboards();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  // The names stay while the dialog is open, even once the deleted rows leave the selection
  const [namesToDelete, setNamesToDelete] = useState<string[] | null>(null);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(dashboards ?? [], {
      filtering: {
        empty: (
          <EmptyState
            title="No dashboards"
            description="You have not created any dashboards."
            action={
              <SpaceBetween size="xs" alignItems="center">
                <Link href={DASHBOARDS_DOCS_URL} external>
                  Read more about Dashboards
                </Link>
                <Button onClick={() => setIsCreateModalOpen(true)}>Create dashboard</Button>
              </SpaceBetween>
            }
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No dashboards match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {},
      selection: { trackBy: 'name' },
    });

  const selectedDashboards = collectionProps.selectedItems ?? [];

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
        columnDefinitions={dashboardColumns(favorites)}
        variant="full-page"
        stickyHeader
        selectionType="multi"
        trackBy="name"
        loading={isPending}
        loadingText="Loading dashboards"
        ariaLabels={{
          selectionGroupLabel: 'Select dashboard',
          allItemsSelectionLabel: () => 'Select all dashboards',
          itemSelectionLabel: (_selection, dashboard) => `Select dashboard ${dashboard.name}`,
          tableLabel: 'Custom Dashboards',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={`(${dashboards?.length ?? 0})`}
            info={<InfoLink topic="Custom Dashboards" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={selectedDashboards.length === 0}
                  onClick={() =>
                    setNamesToDelete(selectedDashboards.map((dashboard) => dashboard.name))
                  }
                >
                  Delete
                </Button>
                <Button variant="primary" onClick={() => setIsCreateModalOpen(true)}>
                  Create dashboard
                </Button>
              </SpaceBetween>
            }
          >
            Custom Dashboards
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Filter dashboards"
            filteringAriaLabel="Filter dashboards"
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
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
      {isCreateModalOpen && <CreateDashboardModal onDismiss={() => setIsCreateModalOpen(false)} />}
      {namesToDelete && (
        <DeleteDashboardsModal
          dashboardNames={namesToDelete}
          onDeleted={(deletedNames) => {
            deletedNames.forEach((name) => replaceFavoriteDashboard(name, null));
            actions.setSelectedItems(
              selectedDashboards.filter((dashboard) => !deletedNames.includes(dashboard.name)),
            );
          }}
          onDismiss={() => setNamesToDelete(null)}
        />
      )}
    </SpaceBetween>
  );
}
