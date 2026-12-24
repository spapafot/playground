import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { matchCountText } from '../../../../utils/match-count';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import { namespaceLabel } from '../../metrics/metrics-model';
import { useMetrics } from '../../metrics/metrics-queries';
import { automaticDashboards, type AutomaticDashboardSummary } from './automatic-dashboards';

const RESOURCE_LABEL = 'automatic dashboards';

/**
 * The Automatic dashboards tab (built without a capture): one dashboard per namespace that has
 * metrics, built from those metrics when it opens.
 */
export function AutomaticDashboardsTable() {
  const metricsQuery = useMetrics();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const dashboards = automaticDashboards(metricsQuery.data ?? []);
  const { items, collectionProps, filterProps, paginationProps, filteredItemsCount, actions } =
    useCollection(dashboards, {
      filtering: {
        filteringFunction: (item, text) =>
          item.namespace.toLowerCase().includes(text.trim().toLowerCase()),
        empty: (
          <EmptyState
            title="No automatic dashboards"
            description="Automatic dashboards appear once a service publishes metrics."
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No automatic dashboards match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {},
    });

  if (metricsQuery.error) {
    return (
      <ResourceErrorAlert
        error={metricsQuery.error}
        resourceLabel="metrics"
        onRetry={() => void metricsQuery.refetch()}
      />
    );
  }

  return (
    <Table<AutomaticDashboardSummary>
      {...collectionProps}
      items={items}
      trackBy="namespace"
      variant="full-page"
      stickyHeader
      loading={metricsQuery.isPending}
      loadingText="Loading automatic dashboards"
      ariaLabels={{ tableLabel: 'Automatic dashboards' }}
      header={
        <Header
          variant="awsui-h1-sticky"
          counter={`(${dashboards.length})`}
          description="Dashboards CloudWatch builds from the metrics each service publishes."
        >
          Automatic dashboards
        </Header>
      }
      columnDefinitions={[
        {
          id: 'name',
          header: 'Name',
          cell: (item) => (
            <RouterLink href={cloudwatchPaths.automaticDashboard(item.namespace)}>
              {namespaceLabel(item.namespace)}
            </RouterLink>
          ),
          sortingComparator: (first, second) =>
            namespaceLabel(first.namespace).localeCompare(namespaceLabel(second.namespace)),
          isRowHeader: true,
        },
        { id: 'namespace', header: 'Namespace', cell: (item) => item.namespace },
        {
          id: 'metrics',
          header: 'Metrics',
          cell: (item) => item.metricCount.toLocaleString('en-US'),
          sortingField: 'metricCount',
        },
      ]}
      filter={
        <TextFilter
          {...filterProps}
          filteringPlaceholder="Find automatic dashboards"
          filteringAriaLabel="Find automatic dashboards"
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
  );
}
