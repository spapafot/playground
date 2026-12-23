import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { TagsTable } from '../../../components/TagsTable';
import { useSplitPanel, type SplitPanelDefinition } from '../../../shell/split-panel';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { useEc2Collection } from '../components/use-ec2-collection';
import { formatGiB, formatListDate, formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { useSnapshots } from '../snapshots/snapshots-queries';
import type { SnapshotSummary } from '../snapshots/snapshots-types';
import {
  useListPreferences,
  ListPreferences,
  TEXT_COLUMN_MAX_WIDTH,
  type ColumnOption,
} from './list-preferences';
import { encryptionLabel, resourceTitle, yesNo } from './volume-format';
import { VolumeActions } from './VolumeActions';
import { AttachedResources, StatusCheck, VolumeDetails, VolumeStatusChecks } from './VolumeDetails';
import { useVolumes } from './volumes-queries';
import type { VolumeSummary } from './volumes-types';

const DAY_MS = 24 * 60 * 60 * 1000;

type Column = TableProps.ColumnDefinition<VolumeSummary> & { id: string; header: string };

const COLUMNS: Column[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (volume) => formatValue(volume.name),
    sortingField: 'name',
    maxWidth: TEXT_COLUMN_MAX_WIDTH,
  },
  {
    id: 'volumeId',
    header: 'Volume ID',
    cell: (volume) => (
      <RouterLink href={ec2Paths.volume(volume.volumeId)}>{volume.volumeId}</RouterLink>
    ),
    sortingField: 'volumeId',
    isRowHeader: true,
  },
  {
    id: 'type',
    header: 'Type',
    cell: (volume) => formatValue(volume.volumeType),
    sortingField: 'volumeType',
  },
  {
    id: 'size',
    header: 'Size',
    cell: (volume) => formatGiB(volume.sizeGiB),
    sortingField: 'sizeGiB',
  },
  { id: 'iops', header: 'IOPS', cell: (volume) => formatValue(volume.iops), sortingField: 'iops' },
  {
    id: 'throughput',
    header: 'Throughput',
    cell: (volume) => formatValue(volume.throughput),
    sortingField: 'throughput',
  },
  { id: 'ownerId', header: 'Owner ID', cell: (volume) => formatValue(volume.ownerId) },
  {
    id: 'snapshotId',
    header: 'Snapshot ID',
    cell: (volume) =>
      volume.snapshotId ? (
        <RouterLink href={ec2Paths.snapshot(volume.snapshotId)}>{volume.snapshotId}</RouterLink>
      ) : (
        MISSING_VALUE
      ),
  },
  {
    id: 'sourceVolumeId',
    header: 'Source volume ID',
    cell: (volume) => formatValue(volume.sourceVolumeId),
  },
  {
    id: 'created',
    header: 'Created',
    cell: (volume) => formatListDate(volume.createTime),
    sortingField: 'createTime',
  },
  {
    id: 'availabilityZone',
    header: 'Availability Zone',
    cell: (volume) => formatValue(volume.availabilityZone),
    sortingField: 'availabilityZone',
  },
  {
    id: 'state',
    header: 'Volume state',
    cell: (volume) => <Ec2StateIndicator state={volume.state} />,
    sortingField: 'state',
  },
  // The emulator has no CloudWatch alarms or initialization data for volumes
  { id: 'alarmStatus', header: 'Alarm status', cell: () => MISSING_VALUE },
  {
    id: 'attachedResources',
    header: 'Attached resources',
    cell: (volume) => <AttachedResources volume={volume} />,
  },
  {
    id: 'statusCheck',
    header: 'Status check',
    cell: (volume) => <StatusCheck status={volume.status} />,
  },
  { id: 'initializationState', header: 'Initialization state', cell: () => MISSING_VALUE },
  {
    id: 'encryption',
    header: 'Encryption',
    cell: (volume) => encryptionLabel(volume.encrypted),
  },
  { id: 'kmsKeyId', header: 'KMS key ID', cell: (volume) => formatValue(volume.kmsKeyId) },
  { id: 'kmsKeyAlias', header: 'KMS key alias', cell: () => MISSING_VALUE },
  {
    id: 'fastSnapshotRestored',
    header: 'Fast snapshot restored',
    cell: (volume) => yesNo(volume.fastRestored),
  },
  {
    id: 'multiAttach',
    header: 'Multi-Attach enabled',
    cell: (volume) => yesNo(volume.multiAttachEnabled),
  },
  { id: 'managed', header: 'Managed', cell: (volume) => String(volume.managed) },
  { id: 'operator', header: 'Operator', cell: (volume) => formatValue(volume.operatorPrincipal) },
];

const COLUMN_OPTIONS: ColumnOption[] = COLUMNS.map((column) => ({
  id: column.id,
  label: column.header,
  alwaysVisible: column.id === 'volumeId',
}));

const HIDDEN_BY_DEFAULT = [
  'ownerId',
  'sourceVolumeId',
  'alarmStatus',
  'initializationState',
  'kmsKeyId',
  'kmsKeyAlias',
  'fastSnapshotRestored',
  'multiAttach',
  'managed',
  'operator',
];

const FILTERING_PROPERTIES = [
  { key: 'name', propertyLabel: 'Name', groupValuesLabel: 'Name values' },
  { key: 'volumeId', propertyLabel: 'Volume ID', groupValuesLabel: 'Volume ID values' },
  { key: 'volumeType', propertyLabel: 'Type', groupValuesLabel: 'Type values' },
  { key: 'state', propertyLabel: 'Volume state', groupValuesLabel: 'Volume state values' },
  {
    key: 'availabilityZone',
    propertyLabel: 'Availability Zone',
    groupValuesLabel: 'Availability Zone values',
  },
  { key: 'snapshotId', propertyLabel: 'Snapshot ID', groupValuesLabel: 'Snapshot ID values' },
];

/** Volumes with an own snapshot started in the last 24 hours. */
function countBackedUp(
  volumes: readonly VolumeSummary[],
  snapshots: readonly SnapshotSummary[],
): number {
  const since = Date.now() - DAY_MS;
  const backedUp = new Set(
    snapshots
      .filter((snapshot) => snapshot.startTime && Date.parse(snapshot.startTime) >= since)
      .map((snapshot) => snapshot.volumeId),
  );
  return volumes.filter((volume) => backedUp.has(volume.volumeId)).length;
}

function FaultToleranceSummary({ volumes }: { volumes: readonly VolumeSummary[] }) {
  const snapshots = useSnapshots('self');
  const backedUp = snapshots.data ? String(countBackedUp(volumes, snapshots.data)) : MISSING_VALUE;
  return (
    <SpaceBetween size="m">
      <Header
        variant="h3"
        info={<InfoLink topic="Snapshot summary" />}
        description="Snapshots to back up volumes can be manually created, or created through automation such as Amazon Data Lifecycle Manager, AWS Backup, custom scripts, or third-party tools."
      >
        Snapshot summary
      </Header>
      <KeyValuePairs
        items={[
          {
            label: 'Volumes backed up in the last 24 hours / Total # volumes',
            value: `${backedUp} / ${volumes.length}`,
          },
        ]}
      />
    </SpaceBetween>
  );
}

function SelectedVolumePanel({ volume }: { volume: VolumeSummary }) {
  return (
    <Tabs
      tabs={[
        { id: 'details', label: 'Details', content: <VolumeDetails volume={volume} /> },
        {
          id: 'status-checks',
          label: 'Status checks',
          content: <VolumeStatusChecks volume={volume} />,
        },
        {
          id: 'tags',
          label: 'Tags',
          content: (
            <TagsTable
              tags={Object.fromEntries(volume.tags.map((tag) => [tag.key, tag.value]))}
              emptyDescription="There are no tags associated with this volume."
            />
          ),
        },
      ]}
    />
  );
}

function splitPanelFor(
  selected: readonly VolumeSummary[],
  volumes: readonly VolumeSummary[],
): SplitPanelDefinition {
  const [first] = selected;
  if (selected.length === 1 && first) {
    return {
      header: resourceTitle(first.volumeId, first.name),
      content: <SelectedVolumePanel volume={first} />,
    };
  }
  if (selected.length > 1) {
    return {
      header: `${selected.length} volumes selected`,
      content: <Box>Select one volume to see its details.</Box>,
    };
  }
  return {
    header: 'Fault tolerance for all volumes in this Region',
    content: <FaultToleranceSummary volumes={volumes} />,
  };
}

export function VolumeListPage() {
  const volumes = useVolumes();
  const navigate = useNavigate();
  const [preferences, setPreferences] = useListPreferences(COLUMN_OPTIONS, HIDDEN_BY_DEFAULT);
  const collection = useEc2Collection(volumes.data, {
    filteringProperties: FILTERING_PROPERTIES,
    filteringPlaceholder: 'Search',
    empty: (
      <EmptyState
        title="You currently have no volumes in this region"
        description=""
        action={<Button onClick={() => navigate(ec2Paths.createVolume)}>Create volume</Button>}
      />
    ),
    trackBy: 'volumeId',
    pageSize: preferences.pageSize,
    defaultSorting: { sortingColumn: { sortingField: 'createTime' }, isDescending: true },
  });
  const selected = collection.collectionProps.selectedItems ?? [];
  const splitPanel = useSplitPanel(splitPanelFor(selected, volumes.data ?? []));

  if (volumes.error && !volumes.data) {
    return (
      <ResourceErrorAlert
        error={volumes.error}
        resourceLabel="volumes"
        onRetry={() => void volumes.refetch()}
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
      selectionType="multi"
      variant="full-page"
      loading={volumes.isPending}
      loadingText="Loading volumes"
      columnDefinitions={COLUMNS}
      columnDisplay={preferences.contentDisplay}
      wrapLines={preferences.wrapLines}
      ariaLabels={{
        selectionGroupLabel: 'Volume selection',
        itemSelectionLabel: (_selection, volume) => volume.volumeId,
        allItemsSelectionLabel: () => 'Select all volumes',
      }}
      header={
        <Header
          variant="awsui-h1-sticky"
          counter={volumes.data ? `(${volumes.data.length})` : undefined}
          info={<InfoLink topic="Volumes" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh volumes"
                onClick={() => void volumes.refetch()}
              />
              <Button onClick={() => navigate(ec2Paths.recycleBinResources('EBS_VOLUME'))}>
                Recycle Bin
              </Button>
              <VolumeActions volumes={selected} />
              <Button variant="primary" onClick={() => navigate(ec2Paths.createVolume)}>
                Create volume
              </Button>
            </SpaceBetween>
          }
        >
          Volumes
        </Header>
      }
      filter={<PropertyFilter {...collection.propertyFilterProps} />}
      pagination={<Pagination {...collection.paginationProps} />}
      preferences={
        <ListPreferences
          preferences={preferences}
          columns={COLUMN_OPTIONS}
          resourceLabel="volumes"
          onChange={setPreferences}
        />
      }
    />
  );
}
