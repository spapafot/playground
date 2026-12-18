import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { EMPTY_VALUE } from '../../../config';
import { ResourceGuard } from '../shared/ResourceGuard';
import { ResourceTagsSection } from '../shared/ResourceTagsSection';
import {
  cloudWatchGroup,
  DETAIL_COLUMNS,
  generalItems,
  reportGroup,
  scopeItems,
} from '../storage-lens/dashboard-items';
import { NoMetricsAlert } from '../storage-lens/NoMetricsAlert';
import { TABLE_BUCKET_SCOPE } from '../storage-lens/storage-lens-form';
import { tableBucketPaths } from '../table-buckets/table-buckets-paths';
import { DeleteTableDashboardModal } from './DeleteTableDashboardModal';
import { TABLE_METRIC_CATEGORY_LABELS } from './table-dashboard-form';
import { tableDashboardPaths } from './table-dashboards-paths';
import { useSetTableDashboardTags, useTableDashboard } from './table-dashboards-queries';
import type { TableDashboard } from './table-dashboards-types';

function DashboardSections({ dashboard }: { dashboard: TableDashboard }) {
  const { name, arn, settings, tags } = dashboard;
  const setTags = useSetTableDashboardTags(name);
  const categories = settings.metricCategories.map(
    (category) => TABLE_METRIC_CATEGORY_LABELS[category],
  );

  return (
    <SpaceBetween size="l">
      <NoMetricsAlert />
      <Container header={<Header variant="h2">General</Header>}>
        <KeyValuePairs columns={DETAIL_COLUMNS} items={generalItems(settings.isEnabled, arn)} />
      </Container>
      <Container header={<Header variant="h2">Dashboard scope</Header>}>
        <KeyValuePairs
          columns={DETAIL_COLUMNS}
          items={scopeItems(
            { mode: settings.scope.mode, bucketNames: settings.scope.tableBuckets },
            TABLE_BUCKET_SCOPE,
            tableBucketPaths.bucket,
          )}
        />
      </Container>
      <Container header={<Header variant="h2">Metrics selection</Header>}>
        <KeyValuePairs
          columns={DETAIL_COLUMNS}
          items={[
            {
              label: 'Advanced metric categories',
              value: categories.join(', ') || EMPTY_VALUE,
            },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Metrics publishing and export</Header>}>
        <KeyValuePairs
          columns={DETAIL_COLUMNS}
          items={[
            cloudWatchGroup(settings.isCloudWatchPublished),
            reportGroup('Metrics export', settings.metricsExport, settings.tableExport),
          ]}
        />
      </Container>
      <ResourceTagsSection resourceType="dashboard" tags={tags} mutation={setTags} />
    </SpaceBetween>
  );
}

export function TableDashboardPage() {
  const { dashboard: name = '' } = useParams();
  const navigate = useNavigate();
  const query = useTableDashboard(name);
  const [isDeleting, setIsDeleting] = useState(false);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            query.data && (
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={() => setIsDeleting(true)}>Delete</Button>
                <Button onClick={() => navigate(tableDashboardPaths.edit(name))}>Edit</Button>
              </SpaceBetween>
            )
          }
        >
          {name}
        </Header>
      }
    >
      <ResourceGuard
        resourceType="dashboard"
        resourceName={name}
        query={query}
        listPath={tableDashboardPaths.list}
        listText="View dashboards"
      >
        {(dashboard) => <DashboardSections dashboard={dashboard} />}
      </ResourceGuard>
      {isDeleting && (
        <DeleteTableDashboardModal
          dashboardName={name}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(tableDashboardPaths.list)}
        />
      )}
    </ContentLayout>
  );
}
