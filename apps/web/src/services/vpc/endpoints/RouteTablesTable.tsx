import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatValue } from '../../ec2/ec2-format';
import type { RouteTableSummary } from '../route-tables/route-table-types';
import { useRouteTables } from '../route-tables/route-tables-queries';
import { formatYesNo } from '../vpc-format';

const COLUMNS: TableProps.ColumnDefinition<RouteTableSummary>[] = [
  { id: 'name', header: 'Name', cell: (table) => formatValue(table.name) },
  {
    id: 'routeTableId',
    header: 'Route table ID',
    cell: (table) => table.routeTableId,
    isRowHeader: true,
  },
  { id: 'main', header: 'Main', cell: (table) => formatYesNo(table.main) },
  {
    id: 'subnets',
    header: 'Associated subnets',
    cell: (table) => table.subnetAssociations.length,
  },
];

interface RouteTablesTableProps {
  vpcId: string | null;
  selectedIds: readonly string[];
  onChange: (routeTableIds: string[]) => void;
}

/** The route tables that get a route to a gateway endpoint. */
export function RouteTablesTable({ vpcId, selectedIds, onChange }: RouteTablesTableProps) {
  const routeTables = useRouteTables(vpcId ?? undefined);
  const items = vpcId === null ? [] : (routeTables.data ?? []);
  if (routeTables.error) {
    return (
      <ResourceErrorAlert
        error={routeTables.error}
        resourceLabel="route tables"
        onRetry={() => void routeTables.refetch()}
      />
    );
  }
  return (
    <Table
      items={items}
      columnDefinitions={COLUMNS}
      trackBy="routeTableId"
      loading={vpcId !== null && routeTables.isPending}
      loadingText="Loading route tables"
      selectionType="multi"
      selectedItems={items.filter((table) => selectedIds.includes(table.routeTableId))}
      onSelectionChange={({ detail }) =>
        onChange(detail.selectedItems.map((table) => table.routeTableId))
      }
      ariaLabels={{
        selectionGroupLabel: 'Route table selection',
        allItemsSelectionLabel: () => 'Select all route tables',
        itemSelectionLabel: (_selection, table) => `Select ${table.routeTableId}`,
      }}
      header={
        <Header
          variant="h2"
          counter={`(${selectedIds.length}/${items.length})`}
          description="Each of these route tables gets a route that sends the service's traffic to the endpoint."
        >
          Route tables
        </Header>
      }
      empty={
        <EmptyState
          title="No route tables"
          description={vpcId === null ? 'Choose a VPC first.' : 'This VPC has no route tables.'}
        />
      }
    />
  );
}
