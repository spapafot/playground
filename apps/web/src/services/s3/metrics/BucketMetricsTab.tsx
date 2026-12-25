import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';

import type { Bucket } from '../../../api/types';
import { EMPTY_VALUE } from '../../../config';
import { BucketConfigurationTable } from '../components/BucketConfigurationTable';
import { QueryGate } from '../components/QueryGate';
import { ObjectFilterSummary } from '../filters/ObjectFilterSummary';
import { buildS3Uri } from '../s3-format';
import { s3Paths } from '../s3-paths';
import {
  type AnalyticsConfiguration,
  metricsApi,
  type MetricsFilter,
  useBucketMetrics,
} from './metrics-api';
import { RequestMetricsSection } from './RequestMetricsSection';

const FILTER_COLUMNS: TableProps.ColumnDefinition<MetricsFilter>[] = [
  { id: 'name', header: 'Filter name', cell: (item) => item.name, isRowHeader: true },
  {
    id: 'scope',
    header: 'Scope',
    cell: (item) => (
      <ObjectFilterSummary filter={item.filter} accessPointArn={item.accessPointArn} />
    ),
  },
];

const ANALYTICS_COLUMNS: TableProps.ColumnDefinition<AnalyticsConfiguration>[] = [
  { id: 'name', header: 'Name', cell: (item) => item.name, isRowHeader: true },
  { id: 'scope', header: 'Scope', cell: (item) => <ObjectFilterSummary filter={item.filter} /> },
  {
    id: 'export',
    header: 'Export destination',
    cell: (item) =>
      item.export ? buildS3Uri(item.export.bucket, item.export.prefix) : EMPTY_VALUE,
  },
];

export function BucketMetricsTab({ bucket }: { bucket: Bucket }) {
  const { name: bucketName } = bucket;
  return (
    <QueryGate query={useBucketMetrics(bucketName)} resourceLabel="bucket metrics">
      {({ metricsFilters, analyticsConfigurations }) => (
        <SpaceBetween size="l">
          {metricsFilters.status === 'ok' && (
            <RequestMetricsSection bucketName={bucketName} filters={metricsFilters.value} />
          )}
          <BucketConfigurationTable
            bucketName={bucketName}
            title="Filters"
            description="Each filter publishes request metrics for the objects it matches."
            section={metricsFilters}
            itemLabel="filter"
            getName={(item) => item.name}
            columnDefinitions={FILTER_COLUMNS}
            createLabel="Create filter"
            createPath={s3Paths.createConfiguration(bucketName, 'metrics')}
            editPath={(name) => s3Paths.editConfiguration(bucketName, 'metrics', name)}
            deleteItems={(names) => metricsApi.deleteFilters(bucketName, names)}
            empty={{ title: 'No filters', description: "You don't have any filters." }}
          />
          <BucketConfigurationTable
            bucketName={bucketName}
            title="Storage Class Analysis"
            description={
              'Analyze storage access patterns to help you decide when to transition objects to ' +
              'the appropriate storage class. The emulator keeps the configurations but analyzes ' +
              'and exports nothing.'
            }
            section={analyticsConfigurations}
            itemLabel="analytics configuration"
            getName={(item) => item.name}
            columnDefinitions={ANALYTICS_COLUMNS}
            createLabel="Create analytics configuration"
            createPath={s3Paths.createConfiguration(bucketName, 'analytics')}
            editPath={(name) => s3Paths.editConfiguration(bucketName, 'analytics', name)}
            deleteItems={(names) => metricsApi.deleteAnalytics(bucketName, names)}
            empty={{
              title: 'No analytics configurations',
              description: "You don't have any analytics configurations.",
            }}
          />
        </SpaceBetween>
      )}
    </QueryGate>
  );
}
