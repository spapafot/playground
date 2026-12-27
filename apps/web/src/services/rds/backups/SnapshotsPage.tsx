import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { RdsStatusIndicator } from '../components/RdsStatusIndicator';
import { formatEngine, formatPort, formatStorage } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { useDbClusters, useDbInstances } from '../rds-queries';
import {
  formatProgress,
  formatSnapshotType,
  formatValue,
  formatYesNo,
  isSystemSnapshot,
  ownerFromArn,
  snapshotKey,
} from './backups-format';
import { useSnapshots } from './backups-queries';
import type { Snapshot } from './backups-types';
import { ExportsTable } from './components/ExportsTable';
import { SnapshotActionsMenu } from './components/SnapshotActionsMenu';

const RESOURCE_LABEL = 'snapshots';
const TAB_PARAM = 'tab';
const MANUAL_TAB = 'manual';
const SYSTEM_TAB = 'system';
const EXPORTS_TAB = 'exports';

type SnapshotsTab = typeof MANUAL_TAB | typeof SYSTEM_TAB;

const TABLE_TEXTS: Readonly<
  Record<SnapshotsTab, { title: string; filterLabel: string; empty: string }>
> = {
  [MANUAL_TAB]: {
    title: 'Manual snapshots',
    filterLabel: 'Filter by manual snapshots',
    empty: 'No Snapshots found, you can take a snapshot using Take Snapshot button',
  },
  [SYSTEM_TAB]: {
    title: 'System snapshots',
    filterLabel: 'Filter by system snapshots',
    empty: 'No system snapshots found. RDS takes them itself, the first one for a new DB instance.',
  },
};

interface SnapshotRow extends Snapshot {
  key: string;
  /** The source database still exists, so its name links to its page. */
  databaseExists: boolean;
}

function DatabaseCell({ row }: { row: SnapshotRow }) {
  if (!row.databaseId) return <>{EMPTY_VALUE}</>;
  if (!row.databaseExists) return <>{row.databaseId}</>;
  return (
    <RouterLink href={rdsPaths.database(row.kind, row.databaseId)}>{row.databaseId}</RouterLink>
  );
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<SnapshotRow>[] = [
  {
    id: 'name',
    header: 'Snapshot name',
    cell: (row) => <RouterLink href={rdsPaths.snapshot(row.kind, row.id)}>{row.id}</RouterLink>,
    sortingField: 'id',
    isRowHeader: true,
  },
  {
    id: 'engineVersion',
    header: 'Engine version',
    cell: (row) => formatValue(row.engineVersion),
    sortingField: 'engineVersion',
  },
  {
    id: 'database',
    header: 'DB instance or cluster',
    cell: (row) => <DatabaseCell row={row} />,
    sortingField: 'databaseId',
  },
  {
    id: 'createTime',
    header: 'Snapshot creation time',
    cell: (row) => formatDateTime(row.createTime),
    sortingField: 'createTime',
  },
  {
    id: 'databaseCreateTime',
    header: 'DB Instance created time',
    cell: (row) => formatDateTime(row.databaseCreateTime),
    sortingField: 'databaseCreateTime',
  },
  {
    id: 'status',
    header: 'Status',
    cell: (row) => <RdsStatusIndicator status={row.status} />,
    sortingField: 'status',
  },
  {
    id: 'progress',
    header: 'Progress',
    cell: (row) => formatProgress(row),
    sortingField: 'percentProgress',
  },
  { id: 'vpc', header: 'VPC', cell: (row) => formatValue(row.vpcId), sortingField: 'vpcId' },
  {
    id: 'snapshotType',
    header: 'Snapshot type',
    cell: (row) => formatSnapshotType(row.snapshotType),
    sortingField: 'snapshotType',
  },
  {
    id: 'storage',
    header: 'Storage',
    cell: (row) => formatStorage(row.allocatedStorage),
    sortingField: 'allocatedStorage',
  },
  {
    id: 'storageType',
    header: 'Storage Type',
    cell: (row) => formatValue(row.storageType),
    sortingField: 'storageType',
  },
  {
    id: 'zone',
    header: 'Zone',
    cell: (row) => formatValue(row.availabilityZone),
    sortingField: 'availabilityZone',
  },
  { id: 'owner', header: 'Owner', cell: (row) => ownerFromArn(row.arn) },
  { id: 'port', header: 'Port', cell: (row) => formatPort(row.port), sortingField: 'port' },
  {
    id: 'encrypted',
    header: 'Encrypted',
    cell: (row) => formatYesNo(row.encrypted),
    sortingField: 'encrypted',
  },
  {
    id: 'engine',
    header: 'Engine',
    cell: (row) => formatEngine(row.engine),
    sortingField: 'engine',
  },
];

function matchesRow(row: SnapshotRow, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [row.id, row.databaseId ?? '', row.status, row.engine, formatEngine(row.engine)].some(
    (field) => field.toLowerCase().includes(searchText),
  );
}

/** The manual snapshots, or the ones that RDS took itself, of DB instances and clusters. */
function SnapshotsTable({ tab }: { tab: SnapshotsTab }) {
  const navigate = useNavigate();
  const { title, filterLabel, empty } = TABLE_TEXTS[tab];
  const instanceSnapshots = useSnapshots('instance');
  const clusterSnapshots = useSnapshots('cluster');
  const { data: instances } = useDbInstances();
  const { data: clusters } = useDbClusters();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const rows = useMemo<SnapshotRow[]>(() => {
    const instanceIds = new Set((instances ?? []).map((instance) => instance.id));
    const clusterIds = new Set((clusters ?? []).map((cluster) => cluster.id));
    return [...(instanceSnapshots.data ?? []), ...(clusterSnapshots.data ?? [])]
      .filter((snapshot) => isSystemSnapshot(snapshot) === (tab === SYSTEM_TAB))
      .map((snapshot) => ({
        ...snapshot,
        key: snapshotKey(snapshot),
        databaseExists:
          snapshot.databaseId !== null &&
          (snapshot.kind === 'instance' ? instanceIds : clusterIds).has(snapshot.databaseId),
      }));
  }, [instanceSnapshots.data, clusterSnapshots.data, instances, clusters, tab]);

  const takeSnapshot = () => navigate(rdsPaths.takeSnapshot);
  const { items, actions, collectionProps, filterProps, paginationProps } = useCollection(rows, {
    filtering: {
      filteringFunction: matchesRow,
      empty: (
        <Box textAlign="center" color="inherit" padding={{ vertical: 'm' }}>
          {empty}
        </Box>
      ),
      noMatch: (
        <EmptyState
          title="No matches"
          description="No snapshots match the filter."
          action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
        />
      ),
    },
    pagination: { pageSize },
    sorting: { defaultState: { sortingColumn: { sortingField: 'id' } } },
    selection: { trackBy: 'key', keepSelection: true },
  });

  // Act on the snapshots as they are now: the selection keeps the rows it had when clicked
  const selectedKeys = new Set((collectionProps.selectedItems ?? []).map((row) => row.key));
  const selected = rows.filter((row) => selectedKeys.has(row.key));
  const error = instanceSnapshots.error ?? clusterSnapshots.error;

  function refresh(): void {
    void instanceSnapshots.refetch();
    void clusterSnapshots.refetch();
  }

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel={RESOURCE_LABEL} onRetry={refresh} />
      )}
      <Table
        {...collectionProps}
        items={items}
        selectionType="multi"
        variant="container"
        loading={instanceSnapshots.isPending || clusterSnapshots.isPending}
        loadingText="Loading snapshots"
        columnDefinitions={COLUMN_DEFINITIONS}
        ariaLabels={{
          selectionGroupLabel: 'Items selection',
          allItemsSelectionLabel: () => 'Select all snapshots',
          itemSelectionLabel: (_selection, row) => `Select ${row.id}`,
          tableLabel: title,
        }}
        header={
          <Header
            counter={`(${rows.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel="Refresh" onClick={refresh} />
                <SnapshotActionsMenu
                  selected={selected}
                  onDeleted={() => actions.setSelectedItems([])}
                />
                {tab === MANUAL_TAB && (
                  <Button variant="primary" onClick={takeSnapshot}>
                    Take snapshot
                  </Button>
                )}
              </SpaceBetween>
            }
          >
            {title}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={filterLabel}
            filteringAriaLabel={filterLabel}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
    </SpaceBetween>
  );
}

/** Snapshots: the Manual tab as captured, the System tab and the Exports in Amazon S3 tab. */
export function SnapshotsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get(TAB_PARAM);
  const activeTab =
    requestedTab === SYSTEM_TAB || requestedTab === EXPORTS_TAB ? requestedTab : MANUAL_TAB;

  return (
    <ContentLayout header={<Header variant="h1">Snapshots</Header>}>
      <Tabs
        ariaLabel="Snapshots table tabs"
        activeTabId={activeTab}
        onChange={({ detail }) =>
          setSearchParams(
            detail.activeTabId === MANUAL_TAB ? {} : { [TAB_PARAM]: detail.activeTabId },
            { replace: true },
          )
        }
        tabs={[
          { id: MANUAL_TAB, label: 'Manual', content: <SnapshotsTable tab={MANUAL_TAB} /> },
          { id: SYSTEM_TAB, label: 'System', content: <SnapshotsTable tab={SYSTEM_TAB} /> },
          {
            id: EXPORTS_TAB,
            label: 'Exports in Amazon S3',
            content: <ExportsTable headingTag="h2" />,
          },
        ]}
      />
    </ContentLayout>
  );
}
