import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { vpcPaths } from '../vpc-paths';
import { EdgeGatewayLink, formatEdgeGatewayType } from './edge-gateways';
import type { EdgeAssociation, RouteTableSummary } from './route-table-types';

const COLUMNS: TableProps.ColumnDefinition<EdgeAssociation>[] = [
  {
    id: 'gatewayId',
    header: 'Gateway ID',
    cell: ({ gatewayId }) => <EdgeGatewayLink gatewayId={gatewayId} />,
    isRowHeader: true,
  },
  { id: 'type', header: 'Type', cell: ({ gatewayId }) => formatEdgeGatewayType(gatewayId) },
  { id: 'state', header: 'State', cell: ({ state }) => <VpcStateIndicator state={state} /> },
];

/** The Edge associations tab: the gateways whose incoming traffic follows this route table. */
export function EdgeAssociationsTab({ routeTable }: { routeTable: RouteTableSummary }) {
  const navigate = useNavigate();
  return (
    <Table
      items={routeTable.edgeAssociations}
      trackBy="gatewayId"
      columnDefinitions={COLUMNS}
      ariaLabels={{ tableLabel: 'Edge associations' }}
      header={
        <Header
          counter={`(${routeTable.edgeAssociations.length})`}
          description="The gateways whose incoming traffic follows the routes of this table."
          actions={
            <Button
              onClick={() => navigate(vpcPaths.editEdgeAssociations(routeTable.routeTableId))}
            >
              Edit edge associations
            </Button>
          }
        >
          Edge associations
        </Header>
      }
      empty={
        <EmptyState title="No edge associations" description="No gateway uses this route table." />
      }
    />
  );
}
