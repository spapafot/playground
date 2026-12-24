import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { useSplitPanel, type SplitPanelDefinition } from '../../../shell/split-panel';
import { useEc2Collection } from '../components/use-ec2-collection';
import { formatDetailDate, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import {
  ListPreferences,
  useListPreferences,
  type ColumnOption,
} from '../volumes/list-preferences';
import { formatList, groupStatusLabel, launchTemplateText } from './asg-format';
import { AutoScalingGroupActions } from './AutoScalingGroupActions';
import { AutoScalingGroupTabs } from './AutoScalingGroupTabs';
import { useAutoScalingGroups } from './auto-scaling-groups-queries';
import type { AutoScalingGroupSummary } from './auto-scaling-groups-types';

/** A group with its display texts as top-level fields, so the property filter can match them. */
interface GroupRow extends AutoScalingGroupSummary {
  launchTemplateLabel: string;
  statusLabel: string;
  availabilityZonesLabel: string;
  instanceCount: number;
}

type Column = TableProps.ColumnDefinition<GroupRow> & { id: string; header: string };

const COLUMNS: Column[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (group) => (
      <RouterLink href={ec2Paths.autoScalingGroup(group.name)}>{group.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'launchTemplate',
    header: 'Launch template/configuration',
    cell: (group) => (
      <>
        {group.launchTemplate?.launchTemplateId ? (
          <RouterLink href={ec2Paths.launchTemplate(group.launchTemplate.launchTemplateId)}>
            {group.launchTemplateLabel}
          </RouterLink>
        ) : (
          group.launchTemplateLabel
        )}
        {group.mixedInstancesPolicy && <Box variant="small">Mixed instances policy</Box>}
      </>
    ),
    sortingField: 'launchTemplateLabel',
  },
  {
    id: 'instances',
    header: 'Instances',
    cell: (group) => String(group.instanceCount),
    sortingField: 'instanceCount',
  },
  {
    id: 'status',
    header: 'Status',
    cell: (group) =>
      group.statusLabel === MISSING_VALUE ? (
        MISSING_VALUE
      ) : (
        <StatusIndicator type="in-progress">{group.statusLabel}</StatusIndicator>
      ),
    sortingField: 'statusLabel',
  },
  {
    id: 'desiredCapacity',
    header: 'Desired capacity',
    cell: (group) => String(group.desiredCapacity),
    sortingField: 'desiredCapacity',
  },
  { id: 'minSize', header: 'Min', cell: (group) => String(group.minSize), sortingField: 'minSize' },
  { id: 'maxSize', header: 'Max', cell: (group) => String(group.maxSize), sortingField: 'maxSize' },
  {
    id: 'availabilityZones',
    header: 'Availability Zones',
    cell: (group) => group.availabilityZonesLabel,
    sortingField: 'availabilityZonesLabel',
  },
  {
    id: 'createdTime',
    header: 'Creation time',
    cell: (group) => formatDetailDate(group.createdTime),
    sortingField: 'createdTime',
  },
];

const COLUMN_OPTIONS: ColumnOption[] = COLUMNS.map((column) => ({
  id: column.id,
  label: column.header,
  alwaysVisible: column.id === 'name',
}));

const FILTERING_PROPERTIES = [
  { key: 'name', propertyLabel: 'Name', groupValuesLabel: 'Name values' },
  {
    key: 'launchTemplateLabel',
    propertyLabel: 'Launch template/configuration',
    groupValuesLabel: 'Launch template/configuration values',
  },
  { key: 'statusLabel', propertyLabel: 'Status', groupValuesLabel: 'Status values' },
  {
    key: 'availabilityZonesLabel',
    propertyLabel: 'Availability Zones',
    groupValuesLabel: 'Availability Zones values',
  },
];

function toRow(group: AutoScalingGroupSummary): GroupRow {
  return {
    ...group,
    launchTemplateLabel: launchTemplateText(group.launchTemplate),
    statusLabel: groupStatusLabel(group) ?? MISSING_VALUE,
    availabilityZonesLabel: formatList(group.availabilityZones),
    instanceCount: group.instances.length,
  };
}

function splitPanelFor(selected: GroupRow | undefined): SplitPanelDefinition {
  if (!selected) {
    return {
      header: 'Select an Auto Scaling group',
      content: <Box>Select an Auto Scaling group to see its details.</Box>,
    };
  }
  return { header: selected.name, content: <AutoScalingGroupTabs group={selected} /> };
}

export function AutoScalingGroupListPage() {
  const groups = useAutoScalingGroups();
  const navigate = useNavigate();
  const [preferences, setPreferences] = useListPreferences(COLUMN_OPTIONS, []);
  const rows = useMemo(() => groups.data?.map(toRow), [groups.data]);
  const collection = useEc2Collection(rows, {
    filteringProperties: FILTERING_PROPERTIES,
    filteringPlaceholder: 'Search your Auto Scaling groups',
    empty: (
      <EmptyState
        title="No Auto Scaling groups"
        description="You don't have any Auto Scaling groups in this Region."
        action={
          <Button onClick={() => navigate(ec2Paths.createAutoScalingGroup)}>
            Create Auto Scaling group
          </Button>
        }
      />
    ),
    trackBy: 'name',
    pageSize: preferences.pageSize,
    defaultSorting: { sortingColumn: { sortingField: 'createdTime' }, isDescending: true },
  });
  // The current row, not the selection snapshot, so the panel follows polling and deletes
  const selectedName = collection.collectionProps.selectedItems?.[0]?.name;
  const selected = rows?.find((row) => row.name === selectedName);
  const splitPanel = useSplitPanel(splitPanelFor(selected));

  if (groups.error && !groups.data) {
    return (
      <ResourceErrorAlert
        error={groups.error}
        resourceLabel="Auto Scaling groups"
        onRetry={() => void groups.refetch()}
      />
    );
  }

  return (
    <Table
      {...collection.collectionProps}
      onSelectionChange={(event) => {
        collection.collectionProps.onSelectionChange?.(event);
        splitPanel.setOpen(true);
      }}
      items={collection.items}
      selectionType="single"
      variant="full-page"
      loading={groups.isPending}
      loadingText="Loading Auto Scaling groups"
      columnDefinitions={COLUMNS}
      columnDisplay={preferences.contentDisplay}
      wrapLines={preferences.wrapLines}
      ariaLabels={{
        selectionGroupLabel: 'Auto Scaling group selection',
        itemSelectionLabel: (_selection, group) => group.name,
      }}
      header={
        <Header
          variant="awsui-h1-sticky"
          counter={groups.data ? `(${groups.data.length})` : undefined}
          info={<InfoLink topic="Auto Scaling groups" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh Auto Scaling groups"
                onClick={() => void groups.refetch()}
              />
              <AutoScalingGroupActions group={selected} />
              <Button variant="primary" onClick={() => navigate(ec2Paths.createAutoScalingGroup)}>
                Create Auto Scaling group
              </Button>
            </SpaceBetween>
          }
        >
          Auto Scaling groups
        </Header>
      }
      filter={<PropertyFilter {...collection.propertyFilterProps} />}
      pagination={<Pagination {...collection.paginationProps} />}
      preferences={
        <ListPreferences
          preferences={preferences}
          columns={COLUMN_OPTIONS}
          resourceLabel="Auto Scaling groups"
          onChange={setPreferences}
        />
      }
    />
  );
}
