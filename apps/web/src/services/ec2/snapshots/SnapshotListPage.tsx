import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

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
import {
  ListPreferences,
  TEXT_COLUMN_MAX_WIDTH,
  SCOPE_FILTER_GRID,
  useListPreferences,
  type ColumnOption,
} from '../volumes/list-preferences';
import { encryptionLabel, resourceTitle } from '../volumes/volume-format';
import { fullSnapshotSize, snapshotProgress, storageTierLabel } from './snapshot-format';
import { SnapshotActions } from './SnapshotActions';
import { SnapshotDetails } from './SnapshotDetails';
import { StorageTierDetails } from './SnapshotSettingsTabs';
import { useSnapshots } from './snapshots-queries';
import { createSnapshotPath } from './snapshots-routes';
import type { SnapshotScope, SnapshotSummary } from './snapshots-types';

/** ?scope=public opens the Public snapshots scope. */
const SNAPSHOT_SCOPE_SEARCH_PARAM = 'scope';

const SCOPE_OPTIONS: Array<{ value: SnapshotScope; label: string }> = [
  { value: 'self', label: 'Owned by me' },
  { value: 'public', label: 'Public snapshots' },
];

type Column = TableProps.ColumnDefinition<SnapshotSummary> & { id: string; header: string };

const COLUMNS: Column[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (item) => formatValue(item.name),
    sortingField: 'name',
    maxWidth: TEXT_COLUMN_MAX_WIDTH,
  },
  {
    id: 'snapshotId',
    header: 'Snapshot ID',
    cell: (item) => (
      <RouterLink href={ec2Paths.snapshot(item.snapshotId)}>{item.snapshotId}</RouterLink>
    ),
    sortingField: 'snapshotId',
    isRowHeader: true,
  },
  {
    id: 'fullSize',
    header: 'Full snapshot size',
    cell: fullSnapshotSize,
    sortingField: 'fullSnapshotSizeBytes',
  },
  {
    id: 'volumeSize',
    header: 'Volume size',
    cell: (item) => formatGiB(item.volumeSizeGiB),
    sortingField: 'volumeSizeGiB',
  },
  {
    id: 'description',
    header: 'Description',
    cell: (item) => formatValue(item.description),
    sortingField: 'description',
    maxWidth: TEXT_COLUMN_MAX_WIDTH,
  },
  {
    id: 'storageTier',
    header: 'Storage tier',
    cell: (item) => storageTierLabel(item.storageTier),
  },
  {
    id: 'state',
    header: 'Snapshot status',
    cell: (item) => <Ec2StateIndicator state={item.state} />,
    sortingField: 'state',
  },
  {
    id: 'started',
    header: 'Started',
    cell: (item) => formatListDate(item.startTime),
    sortingField: 'startTime',
  },
  { id: 'progress', header: 'Progress', cell: snapshotProgress },
  { id: 'encryption', header: 'Encryption', cell: (item) => encryptionLabel(item.encrypted) },
  { id: 'kmsKeyId', header: 'KMS key ID', cell: (item) => formatValue(item.kmsKeyId) },
  { id: 'kmsKeyAlias', header: 'KMS key alias', cell: () => MISSING_VALUE },
  {
    id: 'availabilityZone',
    header: 'Availability Zone (Local Zone)',
    cell: (item) => formatValue(item.availabilityZone),
  },
  { id: 'outpostArn', header: 'Outposts ARN', cell: (item) => formatValue(item.outpostArn) },
];

const COLUMN_OPTIONS: ColumnOption[] = COLUMNS.map((column) => ({
  id: column.id,
  label: column.header,
  alwaysVisible: column.id === 'snapshotId',
}));

// The emulator returns none of these
const HIDDEN_BY_DEFAULT = ['kmsKeyId', 'kmsKeyAlias', 'availabilityZone', 'outpostArn'];

const FILTERING_PROPERTIES = [
  { key: 'name', propertyLabel: 'Name', groupValuesLabel: 'Name values' },
  { key: 'snapshotId', propertyLabel: 'Snapshot ID', groupValuesLabel: 'Snapshot ID values' },
  { key: 'volumeId', propertyLabel: 'Volume ID', groupValuesLabel: 'Volume ID values' },
  { key: 'description', propertyLabel: 'Description', groupValuesLabel: 'Description values' },
  { key: 'state', propertyLabel: 'Snapshot status', groupValuesLabel: 'Snapshot status values' },
];

function splitPanelFor(selected: readonly SnapshotSummary[]): SplitPanelDefinition {
  const [first] = selected;
  if (selected.length === 1 && first) {
    return {
      header: resourceTitle(first.snapshotId, first.name),
      content: (
        <Tabs
          tabs={[
            { id: 'details', label: 'Details', content: <SnapshotDetails snapshot={first} /> },
            {
              id: 'storage-tier',
              label: 'Storage tier',
              content: <StorageTierDetails snapshot={first} />,
            },
            {
              id: 'tags',
              label: 'Tags',
              content: (
                <TagsTable
                  tags={Object.fromEntries(first.tags.map((tag) => [tag.key, tag.value]))}
                  emptyDescription="There are no tags associated with this snapshot."
                />
              ),
            },
          ]}
        />
      ),
    };
  }
  if (selected.length > 1) {
    return {
      header: `${selected.length} snapshots selected`,
      content: <Box>Select one snapshot to see its details.</Box>,
    };
  }
  return { header: 'Snapshots', content: <Box>Select a snapshot above.</Box> };
}

export function SnapshotListPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [scope, setScope] = useState<SnapshotScope>(
    searchParams.get(SNAPSHOT_SCOPE_SEARCH_PARAM) === 'public' ? 'public' : 'self',
  );
  const snapshots = useSnapshots(scope);
  const [preferences, setPreferences] = useListPreferences(COLUMN_OPTIONS, HIDDEN_BY_DEFAULT);
  const collection = useEc2Collection(snapshots.data, {
    filteringProperties: FILTERING_PROPERTIES,
    filteringPlaceholder: 'Search',
    empty: (
      <EmptyState
        title={
          scope === 'self'
            ? 'You currently have no snapshots in this Region.'
            : 'There are no public snapshots in this Region.'
        }
        description=""
        action={
          scope === 'self' ? (
            <Button onClick={() => navigate(createSnapshotPath())}>Create snapshot</Button>
          ) : undefined
        }
      />
    ),
    trackBy: 'snapshotId',
    pageSize: preferences.pageSize,
    defaultSorting: { sortingColumn: { sortingField: 'startTime' }, isDescending: true },
  });
  const selected = collection.collectionProps.selectedItems ?? [];
  const splitPanel = useSplitPanel(splitPanelFor(selected));
  const scopeOption = SCOPE_OPTIONS.find((option) => option.value === scope) ?? null;

  function changeScope(next: SnapshotScope): void {
    setScope(next);
    collection.actions.setSelectedItems([]);
  }

  if (snapshots.error && !snapshots.data) {
    return (
      <ResourceErrorAlert
        error={snapshots.error}
        resourceLabel="snapshots"
        onRetry={() => void snapshots.refetch()}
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
      loading={snapshots.isPending}
      loadingText="Loading snapshots"
      columnDefinitions={COLUMNS}
      columnDisplay={preferences.contentDisplay}
      wrapLines={preferences.wrapLines}
      ariaLabels={{
        selectionGroupLabel: 'Snapshot selection',
        itemSelectionLabel: (_selection, item) => item.snapshotId,
        allItemsSelectionLabel: () => 'Select all snapshots',
      }}
      header={
        <Header
          variant="awsui-h1-sticky"
          counter={snapshots.data ? `(${snapshots.data.length})` : undefined}
          info={<InfoLink topic="Snapshots" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh snapshots"
                onClick={() => void snapshots.refetch()}
              />
              <Button onClick={() => navigate(ec2Paths.recycleBinResources('EBS_SNAPSHOT'))}>
                Recycle Bin
              </Button>
              <SnapshotActions snapshots={selected} owned={scope === 'self'} />
              <Button variant="primary" onClick={() => navigate(createSnapshotPath())}>
                Create snapshot
              </Button>
            </SpaceBetween>
          }
        >
          Snapshots
        </Header>
      }
      filter={
        <Grid gridDefinition={SCOPE_FILTER_GRID}>
          <Select
            inlineLabelText="Snapshot scope"
            options={SCOPE_OPTIONS}
            selectedOption={scopeOption}
            onChange={({ detail }) => changeScope(detail.selectedOption.value as SnapshotScope)}
          />
          <PropertyFilter {...collection.propertyFilterProps} />
        </Grid>
      }
      pagination={<Pagination {...collection.paginationProps} />}
      preferences={
        <ListPreferences
          preferences={preferences}
          columns={COLUMN_OPTIONS}
          resourceLabel="snapshots"
          onChange={setPreferences}
        />
      }
    />
  );
}
