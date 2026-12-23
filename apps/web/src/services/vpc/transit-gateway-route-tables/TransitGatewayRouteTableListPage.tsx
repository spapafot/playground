import type { TableProps } from '@cloudscape-design/components/table';

import { COLUMN_WIDTHS } from '../components/column-widths';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { ResourceLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { formatYesNo } from '../vpc-format';
import { transitGatewayPaths, transitGatewayRouteTablePaths } from '../vpc-paths';
import { getRouteTableActions } from './route-table-actions';
import type { TransitGatewayRouteTableSummary } from './route-tables-api';
import { useTransitGatewayRouteTables } from './route-tables-queries';

const COLUMNS: TableProps.ColumnDefinition<TransitGatewayRouteTableSummary>[] = [
  editableNameColumn(),
  {
    id: 'id',
    header: 'Transit gateway route table ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: (routeTable) => (
      <ResourceLink paths={transitGatewayRouteTablePaths} id={routeTable.routeTableId} />
    ),
    sortingField: 'routeTableId',
    isRowHeader: true,
  },
  {
    id: 'transitGatewayId',
    header: 'Transit gateway ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: (routeTable) => (
      <ResourceLink paths={transitGatewayPaths} id={routeTable.transitGatewayId} />
    ),
    sortingField: 'transitGatewayId',
  },
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: (routeTable) => <VpcStateIndicator state={routeTable.state} />,
    sortingField: 'state',
  },
  {
    id: 'isDefaultAssociation',
    header: 'Default association route table',
    minWidth: COLUMN_WIDTHS.state,
    cell: (routeTable) => formatYesNo(routeTable.isDefaultAssociation),
    sortingField: 'isDefaultAssociation',
  },
  {
    id: 'isDefaultPropagation',
    header: 'Default propagation route table',
    minWidth: COLUMN_WIDTHS.state,
    cell: (routeTable) => formatYesNo(routeTable.isDefaultPropagation),
    sortingField: 'isDefaultPropagation',
  },
];
const ACTIONS = getRouteTableActions();

export function TransitGatewayRouteTableListPage() {
  return (
    <VpcResourceList
      title="Transit gateway route tables"
      resourceType="transit gateway route table"
      paths={transitGatewayRouteTablePaths}
      query={useTransitGatewayRouteTables()}
      columnDefinitions={COLUMNS}
      inlineEdit={useInlineNameEdit<TransitGatewayRouteTableSummary>(
        'transit-gateway-route-tables',
        (routeTable) => routeTable.routeTableId,
      )}
      getId={(routeTable) => routeTable.routeTableId}
      getTexts={({ name, state, transitGatewayId }) => [name, state, transitGatewayId]}
      actions={ACTIONS}
    />
  );
}
