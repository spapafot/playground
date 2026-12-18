import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { EMPTY_VALUE } from '../../../config';
import { s3Paths } from '../s3-paths';
import { ResourceGuard } from '../shared/ResourceGuard';
import { ResourceTagsSection } from '../shared/ResourceTagsSection';
import { storageLensGroupPaths } from '../storage-lens-groups/storage-lens-groups-paths';
import {
  cloudWatchGroup,
  DETAIL_COLUMNS,
  generalItems,
  NameLinks,
  reportGroup,
  scopeItems,
} from './dashboard-items';
import { DeleteDashboardModal } from './DeleteDashboardModal';
import { NoMetricsAlert } from './NoMetricsAlert';
import {
  BUCKET_SCOPE,
  GROUP_FILTER_LABELS,
  METRIC_CATEGORY_LABELS,
  tierOf,
  TIER_LABELS,
} from './storage-lens-form';
import { storageLensPaths } from './storage-lens-paths';
import { useDashboard, useSetDashboardTags } from './storage-lens-queries';
import type { Dashboard, DashboardSettings } from './storage-lens-types';

const ALL_GROUPS_TEXT = 'Include all Storage Lens groups in home Region in this account';

function prefixItems({ prefixAggregation }: DashboardSettings): KeyValuePairsProps.Pair[] {
  if (!prefixAggregation) return [{ label: 'Prefix aggregation', value: 'Disabled' }];
  return [
    { label: 'Prefix aggregation', value: 'Enabled' },
    { label: 'Prefix delimiter', value: prefixAggregation.delimiter },
    { label: 'Prefix depth', value: prefixAggregation.maxDepth },
    { label: 'Prefix threshold', value: `${prefixAggregation.minStoragePercentage}%` },
  ];
}

function groupItems({ storageLensGroups }: DashboardSettings): KeyValuePairsProps.Pair[] {
  const label = 'Storage Lens group aggregation';
  if (!storageLensGroups) return [{ label, value: 'Disabled' }];
  const { mode, names } = storageLensGroups;
  return [
    { label, value: 'Enabled' },
    mode === 'all'
      ? { label: 'Storage Lens groups', value: ALL_GROUPS_TEXT }
      : {
          label: GROUP_FILTER_LABELS[mode],
          value: <NameLinks names={names} hrefOf={storageLensGroupPaths.group} />,
        },
  ];
}

function DashboardSections({ dashboard }: { dashboard: Dashboard }) {
  const { name, arn, settings, tags } = dashboard;
  const setTags = useSetDashboardTags(name);
  const categories = settings.metricCategories.map((category) => METRIC_CATEGORY_LABELS[category]);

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
            { mode: settings.scope.mode, bucketNames: settings.scope.buckets },
            BUCKET_SCOPE,
            s3Paths.bucket,
          )}
        />
      </Container>
      <Container header={<Header variant="h2">Storage Lens tier</Header>}>
        <KeyValuePairs
          columns={DETAIL_COLUMNS}
          items={[
            { label: 'Tier', value: TIER_LABELS[tierOf(settings)] },
            {
              label: 'Advanced metric categories',
              value: categories.join(', ') || EMPTY_VALUE,
            },
            ...prefixItems(settings),
            ...groupItems(settings),
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Metrics publishing and export</Header>}>
        <KeyValuePairs
          columns={DETAIL_COLUMNS}
          items={[
            cloudWatchGroup(settings.isCloudWatchPublished),
            reportGroup('Default metrics report', settings.metricsExport, settings.tableExport),
            reportGroup(
              'Expanded prefixes metrics report',
              settings.expandedPrefixesExport?.bucket ?? null,
              settings.expandedPrefixesExport?.table ?? null,
            ),
          ]}
        />
      </Container>
      <ResourceTagsSection resourceType="dashboard" tags={tags} mutation={setTags} />
    </SpaceBetween>
  );
}

export function DashboardPage() {
  const { dashboard: name = '' } = useParams();
  const navigate = useNavigate();
  const query = useDashboard(name);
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
                <Button onClick={() => navigate(storageLensPaths.edit(name))}>Edit</Button>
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
        listPath={storageLensPaths.list}
        listText="View dashboards"
      >
        {(dashboard) => <DashboardSections dashboard={dashboard} />}
      </ResourceGuard>
      {isDeleting && (
        <DeleteDashboardModal
          dashboardName={name}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(storageLensPaths.list)}
        />
      )}
    </ContentLayout>
  );
}
