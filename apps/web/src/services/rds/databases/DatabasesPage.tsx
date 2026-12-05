import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import Toggle from '@cloudscape-design/components/toggle';
import { useQueries } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { RdsStatusIndicator } from '../components/RdsStatusIndicator';
import { type DatabaseKind, rdsPaths } from '../rds-paths';
import { useDbClusters, useDbInstances } from '../rds-queries';
import { DatabaseActionsMenu } from './actions/DatabaseActionsMenu';
import { canModify, modifyPath } from './database-actions';
import { buildDatabaseRows, type DatabaseRow, type RowExtras, rowKey } from './database-rows';
import { pendingMaintenanceQuery, recommendationsQuery } from './databases-queries';

const RESOURCE_LABEL = 'databases';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<DatabaseRow>[] = [
  {
    id: 'id',
    header: 'DB identifier',
    cell: (row) => (
      <RouterLink href={rdsPaths.database(row.target.kind, row.id)}>{row.id}</RouterLink>
    ),
    sortingField: 'id',
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (row) => <RdsStatusIndicator status={row.status} />,
    sortingField: 'status',
  },
  { id: 'role', header: 'Role', cell: (row) => row.role, sortingField: 'role' },
  { id: 'engine', header: 'Engine', cell: (row) => row.engine, sortingField: 'engine' },
  {
    id: 'upgradeRolloutOrder',
    header: 'Upgrade rollout order',
    cell: (row) => row.upgradeRolloutOrder,
    sortingField: 'upgradeRolloutOrder',
  },
  { id: 'zone', header: 'Region & AZ', cell: (row) => row.zone, sortingField: 'zone' },
  { id: 'size', header: 'Size', cell: (row) => row.size, sortingField: 'size' },
  {
    id: 'recommendations',
    header: 'Recommendations',
    cell: (row) => row.recommendations,
    sortingField: 'recommendationCount',
  },
  {
    id: 'maintenance',
    header: 'Maintenance',
    cell: (row) => row.maintenance,
    sortingField: 'maintenance',
  },
  { id: 'vpc', header: 'VPC', cell: (row) => row.vpc, sortingField: 'vpc' },
  { id: 'multiAZ', header: 'Multi-AZ', cell: (row) => row.multiAZ, sortingField: 'multiAZ' },
];

function matchesRow(row: DatabaseRow, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [row.id, row.status, row.role, row.engine, row.zone, row.size, row.vpc].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

interface DatabaseRef {
  kind: DatabaseKind;
  id: string;
  status: string;
}

/**
 * Each row's recommendations and pending maintenance, by row key. RDS answers both per
 * resource, so the list asks once for each database; neither polls.
 */
function useRowExtras(
  databases: readonly DatabaseRef[],
  listsAreCurrent: boolean,
): (key: string) => RowExtras {
  // The cached lists can still hold a database that was just deleted; asking for its extras
  // before the lists refetch would answer 404, so wait for them and skip deleting ones
  const isAsked = ({ status }: DatabaseRef) => listsAreCurrent && status !== 'deleting';
  const recommendations = useQueries({
    queries: databases.map((database) => ({
      ...recommendationsQuery(database.kind, database.id),
      enabled: isAsked(database),
    })),
  });
  const maintenance = useQueries({
    queries: databases.map((database) => ({
      ...pendingMaintenanceQuery(database.kind, database.id),
      enabled: isAsked(database),
    })),
  });
  const byKey = new Map<string, RowExtras>(
    databases.map(({ kind, id }, index) => [
      rowKey(kind, id),
      { recommendations: recommendations[index]?.data, maintenance: maintenance[index]?.data },
    ]),
  );
  return (key) => byKey.get(key) ?? {};
}

/** The Databases list: clusters with their instances nested, as the console's tree table. */
export function DatabasesPage() {
  const navigate = useNavigate();
  const instancesQuery = useDbInstances();
  const clustersQuery = useDbClusters();
  const [groupResources, setGroupResources] = useState(true);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [collapsedKeys, setCollapsedKeys] = useState<ReadonlySet<string>>(new Set());
  const instances = instancesQuery.data;
  const clusters = clustersQuery.data;

  const databases = useMemo<DatabaseRef[]>(
    () => [
      ...(clusters ?? []).map(({ id, status }) => ({ kind: 'cluster' as const, id, status })),
      ...(instances ?? []).map(({ id, status }) => ({ kind: 'instance' as const, id, status })),
    ],
    [clusters, instances],
  );
  const extrasFor = useRowExtras(
    databases,
    instancesQuery.isFetchedAfterMount && clustersQuery.isFetchedAfterMount,
  );
  const rows = buildDatabaseRows(instances ?? [], clusters ?? [], groupResources, extrasFor);

  const createButton = (
    <Button onClick={() => navigate(rdsPaths.createDatabase)}>Create database</Button>
  );
  const { items, actions, collectionProps, filterProps, paginationProps } = useCollection(rows, {
    filtering: {
      filteringFunction: matchesRow,
      empty: (
        <EmptyState
          title="No resources"
          description="No resources to display"
          action={createButton}
        />
      ),
      noMatch: (
        <EmptyState
          title="No matches"
          description="No databases match the filter."
          action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
        />
      ),
    },
    pagination: { pageSize },
    sorting: { defaultState: { sortingColumn: { sortingField: 'id' } } },
    selection: { trackBy: 'key', keepSelection: true },
    expandableRows: groupResources
      ? { getId: (row) => row.key, getParentId: (row) => row.parentKey }
      : undefined,
  });

  // The selection keeps the row it had when it was clicked; act on the row as it is now
  const selectedKey = collectionProps.selectedItems?.[0]?.key;
  const selectedRow = rows.find((row) => row.key === selectedKey) ?? null;
  const target = selectedRow?.target ?? null;

  // Parents start expanded, as in the console; the user's collapses are remembered
  const treeProps = collectionProps.expandableRows;
  const expandableRows: TableProps.ExpandableRows<DatabaseRow> | undefined = treeProps && {
    ...treeProps,
    expandedItems: rows.filter(
      (row) => treeProps.isItemExpandable(row) && !collapsedKeys.has(row.key),
    ),
    onExpandableItemToggle: ({ detail }) =>
      setCollapsedKeys((current) => {
        const next = new Set(current);
        if (detail.expanded) next.delete(detail.item.key);
        else next.add(detail.item.key);
        return next;
      }),
  };

  const error = instancesQuery.error ?? clustersQuery.error;

  function refresh(): void {
    void instancesQuery.refetch();
    void clustersQuery.refetch();
  }

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel={RESOURCE_LABEL} onRetry={refresh} />
      )}
      <Table
        {...collectionProps}
        expandableRows={expandableRows}
        items={items}
        selectionType="single"
        variant="full-page"
        loading={instancesQuery.isPending || clustersQuery.isPending}
        loadingText="Loading databases"
        columnDefinitions={COLUMN_DEFINITIONS}
        ariaLabels={{
          selectionGroupLabel: 'Items selection',
          itemSelectionLabel: (_selection, row) => `Select ${row.id}`,
          tableLabel: 'Databases table content',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={`(${rows.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs" alignItems="center">
                <Toggle
                  checked={groupResources}
                  onChange={({ detail }) => setGroupResources(detail.checked)}
                >
                  Group resources
                </Toggle>
                <Button iconName="refresh" ariaLabel="Refresh" onClick={refresh} />
                <Button
                  disabled={!target || !canModify(target)}
                  onClick={() => target && navigate(modifyPath(target))}
                >
                  Modify
                </Button>
                <DatabaseActionsMenu target={target} />
                <Button variant="primary" onClick={() => navigate(rdsPaths.createDatabase)}>
                  Create database
                </Button>
              </SpaceBetween>
            }
          >
            Databases
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Filter by databases"
            filteringAriaLabel="Filter by databases"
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
