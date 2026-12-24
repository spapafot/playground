import type { TableProps } from '@cloudscape-design/components/table';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { BlocksTable } from '../components/BlocksTable';
import { ResourceLink } from '../components/network-links';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import {
  customerGatewayPaths,
  transitGatewayPaths,
  virtualPrivateGatewayPaths,
  vpnConnectionPaths,
} from '../vpc-paths';
import { formatRouting } from './vpn-connection-format';
import type { VpnConnectionSummary } from './vpn-connections-api';
import { useVpnConnections } from './vpn-connections-queries';

type GatewayKey = 'customerGatewayId' | 'virtualPrivateGatewayId' | 'transitGatewayId';

const COLUMNS: TableProps.ColumnDefinition<VpnConnectionSummary>[] = [
  { id: 'name', header: 'Name', cell: (connection) => connection.name ?? '-' },
  {
    id: 'id',
    header: 'VPN ID',
    cell: ({ vpnConnectionId }) => <ResourceLink paths={vpnConnectionPaths} id={vpnConnectionId} />,
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    cell: (connection) => <VpcStateIndicator state={connection.state} />,
  },
];
const CUSTOMER_GATEWAY_COLUMN: TableProps.ColumnDefinition<VpnConnectionSummary> = {
  id: 'customerGatewayId',
  header: 'Customer gateway',
  cell: (connection) => (
    <ResourceLink paths={customerGatewayPaths} id={connection.customerGatewayId} />
  ),
};
/** The gateway on the other side of the connection. */
const OTHER_GATEWAY_COLUMNS: Record<
  GatewayKey,
  TableProps.ColumnDefinition<VpnConnectionSummary>
> = {
  customerGatewayId: {
    id: 'targetGatewayId',
    header: 'Target gateway',
    cell: ({ virtualPrivateGatewayId, transitGatewayId }) =>
      transitGatewayId ? (
        <ResourceLink paths={transitGatewayPaths} id={transitGatewayId} />
      ) : (
        <ResourceLink paths={virtualPrivateGatewayPaths} id={virtualPrivateGatewayId} />
      ),
  },
  virtualPrivateGatewayId: CUSTOMER_GATEWAY_COLUMN,
  transitGatewayId: CUSTOMER_GATEWAY_COLUMN,
};

interface GatewayVpnConnectionsTabProps {
  /** Which side of the connections the gateway is. */
  gatewayKey: GatewayKey;
  gatewayId: string;
}

/** The "Site-to-Site VPN connections" tab of a customer, virtual private or transit gateway. */
export function GatewayVpnConnectionsTab({ gatewayKey, gatewayId }: GatewayVpnConnectionsTabProps) {
  const { data = [], error, isPending, refetch } = useVpnConnections();
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="VPN connections"
        onRetry={() => void refetch()}
      />
    );
  }
  return (
    <BlocksTable
      title="Site-to-Site VPN connections"
      blocks={data.filter((connection) => connection[gatewayKey] === gatewayId)}
      columns={[
        ...COLUMNS,
        OTHER_GATEWAY_COLUMNS[gatewayKey],
        { id: 'routing', header: 'Routing', cell: formatRouting },
      ]}
      getKey={(connection) => connection.vpnConnectionId}
      loading={isPending}
      emptyTitle="No VPN connections"
      emptyDescription="No Site-to-Site VPN connection uses this gateway."
    />
  );
}
