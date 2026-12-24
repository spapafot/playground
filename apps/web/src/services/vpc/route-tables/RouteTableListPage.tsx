import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { useSplitPanel } from '../../../shell/split-panel';
import { useEc2Collection } from '../../ec2/components/use-ec2-collection';
import { formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import {
  TAG_FILTER_PROPERTY,
  useTagFilterRows,
  type WithTagValues,
} from '../components/tag-filter';
import { formatIdWithName, formatYesNo } from '../vpc-format';
import { useVpcFilteredQuery } from '../vpc-filter/use-vpc-filter';
import { vpcPaths } from '../vpc-paths';
import { currentSelection } from '../components/current-selection';
import { useRouteTableActions } from './RouteTableActions';
import {
  formatExplicitAssociations,
  RouteTableDetailsContainer,
} from './RouteTableDetailsContainer';
import type { RouteTableSummary } from './route-table-types';
import { useRouteTables } from './route-tables-queries';
import { RoutesTable } from './RoutesTable';

const FILTERING_PROPERTIES = [
  { key: 'name', propertyLabel: 'Name', operators: [':', '!:', '=', '!='] },
  { key: 'routeTableId', propertyLabel: 'Route table ID', operators: [':', '=', '!='] },
  { key: 'vpcId', propertyLabel: 'VPC', operators: [':', '=', '!='] },
  { key: 'ownerId', propertyLabel: 'Owner ID', operators: [':', '=', '!='] },
  TAG_FILTER_PROPERTY,
].map((property) => ({ ...property, groupValuesLabel: `${property.propertyLabel} values` }));

const COLUMNS: TableProps.ColumnDefinition<WithTagValues<RouteTableSummary>>[] = [
  editableNameColumn(),
  {
    id: 'routeTableId',
    header: 'Route table ID',
    cell: (table) => (
      <RouterLink href={vpcPaths.routeTable(table.routeTableId)}>{table.routeTableId}</RouterLink>
    ),
    sortingField: 'routeTableId',
    isRowHeader: true,
  },
  {
    id: 'explicitAssociations',
    header: 'Explicit subnet associations',
    cell: (table) => formatExplicitAssociations(table.subnetAssociations),
  },
  {
    id: 'edgeAssociations',
    header: 'Edge associations',
    cell: (table) =>
      formatValue(table.edgeAssociations.map(({ gatewayId }) => gatewayId).join(', ')),
  },
  { id: 'main', header: 'Main', cell: (table) => formatYesNo(table.main), sortingField: 'main' },
  {
    id: 'vpc',
    header: 'VPC',
    cell: (table) =>
      table.vpcId ? (
        <RouterLink href={vpcPaths.vpc(table.vpcId)}>
          {formatIdWithName(table.vpcId, table.vpcName)}
        </RouterLink>
      ) : (
        MISSING_VALUE
      ),
    sortingField: 'vpcId',
  },
  { id: 'owner', header: 'Owner ID', cell: (table) => formatValue(table.ownerId) },
];

const vpcIdsOf = (table: RouteTableSummary) => [table.vpcId];

export function RouteTableListPage() {
  const navigate = useNavigate();
  const { query: routeTables, notice } = useVpcFilteredQuery(useRouteTables(), vpcIdsOf);
  const rows = useTagFilterRows(routeTables.data);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const inlineEdit = useInlineNameEdit<WithTagValues<RouteTableSummary>>(
    'route-tables',
    (table) => table.routeTableId,
  );
  const collection = useEc2Collection(rows, {
    filteringProperties: FILTERING_PROPERTIES,
    filteringPlaceholder: 'Find route tables by attribute or tag',
    empty: (
      <EmptyState
        title="No route tables"
        description="You don't have any route tables in this Region."
        action={
          <Button onClick={() => navigate(vpcPaths.createRouteTable())}>Create route table</Button>
        }
      />
    ),
    trackBy: 'routeTableId',
    pageSize,
  });
  const [selected] = currentSelection(
    collection.collectionProps.selectedItems,
    rows,
    (table) => table.routeTableId,
  );
  const actions = useRouteTableActions({
    routeTable: selected,
    onDeleted: () => collection.actions.setSelectedItems([]),
  });

  const splitPanel = useSplitPanel(
    selected
      ? {
          header: selected.name
            ? `${selected.routeTableId} / ${selected.name}`
            : selected.routeTableId,
          content: (
            <SpaceBetween size="l">
              <RouteTableDetailsContainer routeTable={selected} />
              <RoutesTable routeTable={selected} />
            </SpaceBetween>
          ),
        }
      : {
          header: 'Select a route table',
          content: (
            <Box color="text-status-inactive">Select a route table above to see its details.</Box>
          ),
        },
  );

  function onAction(id: string): void {
    if (id === 'create') navigate(vpcPaths.createRouteTable());
    else if (id === 'view' && selected) navigate(vpcPaths.routeTable(selected.routeTableId));
    else actions.onItemClick(id);
  }

  return (
    <>
      {routeTables.error && routeTables.data && (
        <ResourceErrorAlert
          error={routeTables.error}
          resourceLabel="route tables"
          onRetry={() => void routeTables.refetch()}
        />
      )}
      <Table
        {...collection.collectionProps}
        empty={
          routeTables.error && !routeTables.data ? (
            <ResourceErrorAlert
              error={routeTables.error}
              resourceLabel="route tables"
              onRetry={() => void routeTables.refetch()}
            />
          ) : (
            collection.collectionProps.empty
          )
        }
        onSelectionChange={(event) => {
          collection.collectionProps.onSelectionChange?.(event);
          splitPanel.setOpen(true);
        }}
        items={collection.items}
        selectionType="single"
        variant="full-page"
        loading={routeTables.isPending}
        loadingText="Loading route tables"
        columnDefinitions={COLUMNS}
        submitEdit={inlineEdit.submitEdit}
        ariaLabels={{
          ...inlineEdit.ariaLabels,
          selectionGroupLabel: 'Route table selection',
          itemSelectionLabel: (_selection, table) => `Select ${table.routeTableId}`,
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={routeTables.data ? `(${routeTables.data?.length ?? 0})` : undefined}
            description={notice}
            info={<InfoLink topic="Route tables" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh route tables"
                  loading={routeTables.isFetching && !routeTables.isPending}
                  onClick={() => void routeTables.refetch()}
                />
                <ButtonDropdown
                  items={[
                    { id: 'create', text: 'Create route table' },
                    { id: 'view', text: 'View details', disabled: !selected },
                    ...actions.items,
                  ]}
                  onItemClick={({ detail }) => onAction(detail.id)}
                >
                  Actions
                </ButtonDropdown>
                <Button variant="primary" onClick={() => navigate(vpcPaths.createRouteTable())}>
                  Create route table
                </Button>
              </SpaceBetween>
            }
          >
            Route tables
          </Header>
        }
        filter={<PropertyFilter {...collection.propertyFilterProps} />}
        pagination={<Pagination {...collection.paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="route tables"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {actions.modals}
    </>
  );
}
