import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { EmulatorLimitAlert } from '../components/EmulatorLimitAlert';
import { VirtualPrivateGatewayLink } from '../components/network-links';
import { useVirtualPrivateGateways } from '../virtual-private-gateways/virtual-private-gateways-queries';
import { formatYesNo } from '../vpc-format';
import { vpcPaths } from '../vpc-paths';
import type { RouteTableSummary } from './route-table-types';

interface PropagationRow {
  gatewayId: string;
  isPropagating: boolean;
}

const COLUMNS: TableProps.ColumnDefinition<PropagationRow>[] = [
  {
    id: 'gatewayId',
    header: 'Virtual private gateway',
    cell: ({ gatewayId }) => <VirtualPrivateGatewayLink gatewayId={gatewayId} />,
    isRowHeader: true,
  },
  {
    id: 'propagation',
    header: 'Propagation',
    cell: ({ isPropagating }) => formatYesNo(isPropagating),
  },
];

/** The Route propagation tab: the gateway of the VPC, and whether it adds its routes. */
export function RoutePropagationTab({ routeTable }: { routeTable: RouteTableSummary }) {
  const navigate = useNavigate();
  const gateways = useVirtualPrivateGateways();
  const { routeTableId, vpcId, propagatingGatewayIds } = routeTable;
  const attachedIds = (gateways.data ?? [])
    .filter((gateway) => gateway.vpcId === vpcId)
    .map((gateway) => gateway.virtualPrivateGatewayId);
  const rows = [...new Set([...attachedIds, ...propagatingGatewayIds])].map((gatewayId) => ({
    gatewayId,
    isPropagating: propagatingGatewayIds.includes(gatewayId),
  }));
  return (
    <SpaceBetween size="l">
      <EmulatorLimitAlert limit="route-propagation" />
      <Table
        items={rows}
        trackBy="gatewayId"
        columnDefinitions={COLUMNS}
        loading={gateways.isPending}
        loadingText="Loading virtual private gateways"
        ariaLabels={{ tableLabel: 'Route propagation' }}
        header={
          <Header
            counter={`(${rows.length})`}
            description="A gateway with propagation adds the routes of its VPN connections to this table."
            actions={
              <Button onClick={() => navigate(vpcPaths.editRoutePropagation(routeTableId))}>
                Edit route propagation
              </Button>
            }
          >
            Route propagation
          </Header>
        }
        empty={
          <EmptyState
            title="No virtual private gateway"
            description="No virtual private gateway is attached to this VPC."
          />
        }
      />
    </SpaceBetween>
  );
}
