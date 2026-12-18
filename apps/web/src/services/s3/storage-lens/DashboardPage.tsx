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

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_REGION, EMPTY_VALUE } from '../../../config';
import { formatRegion } from '../../../utils/format';
import { s3Paths } from '../s3-paths';
import { ResourceGuard } from '../shared/ResourceGuard';
import { ResourceTagsSection } from '../shared/ResourceTagsSection';
import { storageLensGroupPaths } from '../storage-lens-groups/storage-lens-groups-paths';
import { DeleteDashboardModal } from './DeleteDashboardModal';
import { NoMetricsAlert } from './NoMetricsAlert';
import {
  EXPORT_ENCRYPTION_LABELS,
  GROUP_FILTER_LABELS,
  METRIC_CATEGORY_LABELS,
  REPORT_BUCKET_TYPE_LABELS,
  SCOPE_LABELS,
  tierOf,
  TIER_LABELS,
} from './storage-lens-form';
import { storageLensPaths } from './storage-lens-paths';
import { useDashboard, useSetDashboardTags } from './storage-lens-queries';
import type {
  Dashboard,
  DashboardSettings,
  MetricsExport,
  TableExport,
} from './storage-lens-types';

const ALL_GROUPS_TEXT = 'Include all Storage Lens groups in home Region in this account';

function BucketLinks({ bucketNames }: { bucketNames: readonly string[] }) {
  return (
    <SpaceBetween size="xxs">
      {bucketNames.map((name) => (
        <RouterLink key={name} href={s3Paths.bucket(name)}>
          {name}
        </RouterLink>
      ))}
    </SpaceBetween>
  );
}

function scopeItems({ mode, buckets }: DashboardSettings['scope']): KeyValuePairsProps.Pair[] {
  const modeItem = { label: 'Buckets', value: SCOPE_LABELS[mode] };
  if (mode === 'all') return [modeItem];
  return [
    modeItem,
    {
      label: mode === 'include' ? 'Buckets to include' : 'Buckets to exclude',
      value: <BucketLinks bucketNames={buckets} />,
    },
  ];
}

function prefixItems({ prefixAggregation }: DashboardSettings): KeyValuePairsProps.Pair[] {
  if (!prefixAggregation) return [{ label: 'Prefix aggregation', value: 'Disabled' }];
  return [
    { label: 'Prefix aggregation', value: 'Enabled' },
    { label: 'Prefix delimiter', value: prefixAggregation.delimiter },
    { label: 'Prefix depth', value: prefixAggregation.maxDepth },
    { label: 'Prefix threshold', value: `${prefixAggregation.minStoragePercentage}%` },
  ];
}

function GroupLinks({ names }: { names: readonly string[] }) {
  return (
    <SpaceBetween size="xxs">
      {names.map((name) => (
        <RouterLink key={name} href={storageLensGroupPaths.group(name)}>
          {name}
        </RouterLink>
      ))}
    </SpaceBetween>
  );
}

function groupItems({ storageLensGroups }: DashboardSettings): KeyValuePairsProps.Pair[] {
  const label = 'Storage Lens group aggregation';
  if (!storageLensGroups) return [{ label, value: 'Disabled' }];
  const { mode, names } = storageLensGroups;
  return [
    { label, value: 'Enabled' },
    mode === 'all'
      ? { label: 'Storage Lens groups', value: ALL_GROUPS_TEXT }
      : { label: GROUP_FILTER_LABELS[mode], value: <GroupLinks names={names} /> },
  ];
}

function encryptionItems({ encryption, kmsKeyArn }: TableExport): KeyValuePairsProps.Pair[] {
  const items: KeyValuePairsProps.Pair[] = [
    {
      label: 'Encryption of the export',
      value: encryption === 'none' ? EMPTY_VALUE : EXPORT_ENCRYPTION_LABELS[encryption],
    },
  ];
  if (kmsKeyArn) {
    items.push({
      label: 'AWS KMS key ARN',
      value: <CopyableValue label="AWS KMS key ARN" value={kmsKeyArn} />,
    });
  }
  return items;
}

function bucketItems({ format, bucketName, prefix }: MetricsExport): KeyValuePairsProps.Pair[] {
  return [
    { label: 'Bucket type', value: REPORT_BUCKET_TYPE_LABELS.general },
    { label: 'Output format', value: format === 'Parquet' ? 'Apache Parquet' : format },
    { label: 'Destination bucket', value: <BucketLinks bucketNames={[bucketName]} /> },
    { label: 'Destination prefix', value: prefix ?? EMPTY_VALUE },
  ];
}

/** One group per report, listing each destination the report has. */
function reportGroup(
  title: string,
  bucket: MetricsExport | null,
  table: TableExport | null,
): KeyValuePairsProps.Group {
  const items: KeyValuePairsProps.Pair[] = [
    { label: 'Status', value: bucket || table ? 'Enabled' : 'Disabled' },
  ];
  if (bucket) items.push(...bucketItems(bucket), ...encryptionItems(bucket));
  if (table) {
    items.push(
      { label: 'Bucket type', value: REPORT_BUCKET_TYPE_LABELS.table },
      ...encryptionItems(table),
    );
  }
  return { type: 'group', title, items };
}

function DashboardSections({ dashboard }: { dashboard: Dashboard }) {
  const { name, arn, settings, tags } = dashboard;
  const setTags = useSetDashboardTags(name);
  const categories = settings.metricCategories.map((category) => METRIC_CATEGORY_LABELS[category]);

  return (
    <SpaceBetween size="l">
      <NoMetricsAlert />
      <Container header={<Header variant="h2">General</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Home Region', value: formatRegion(DEFAULT_REGION) },
            { label: 'Status', value: settings.isEnabled ? 'Enabled' : 'Disabled' },
            {
              label: 'Amazon Resource Name (ARN)',
              value: <CopyableValue label="Dashboard ARN" value={arn} />,
            },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Dashboard scope</Header>}>
        <KeyValuePairs columns={3} items={scopeItems(settings.scope)} />
      </Container>
      <Container header={<Header variant="h2">Storage Lens tier</Header>}>
        <KeyValuePairs
          columns={3}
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
          columns={3}
          items={[
            {
              type: 'group',
              title: 'Metrics publishing',
              items: [
                {
                  label: 'CloudWatch publishing',
                  value: settings.isCloudWatchPublished ? 'Enabled' : 'Disabled',
                },
              ],
            },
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
