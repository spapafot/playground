import type { TableProps } from '@cloudscape-design/components/table';

import { formatValue } from '../../ec2/ec2-format';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { ResourceLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import {
  customerGatewayPaths,
  transitGatewayPaths,
  virtualPrivateGatewayPaths,
  vpnConnectionPaths,
} from '../vpc-paths';
import { useVpnConnectionActions } from './vpn-connection-actions';
import { formatRouting } from './vpn-connection-format';
import type { VpnConnectionSummary } from './vpn-connections-api';
import { useVpnConnections } from './vpn-connections-queries';

const COLUMNS: TableProps.ColumnDefinition<VpnConnectionSummary>[] = [
  editableNameColumn(),
  {
    id: 'id',
    header: 'VPN ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ vpnConnectionId }) => <ResourceLink paths={vpnConnectionPaths} id={vpnConnectionId} />,
    sortingField: 'vpnConnectionId',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: (connection) => <VpcStateIndicator state={connection.state} />,
    sortingField: 'state',
  },
  {
    id: 'virtualPrivateGatewayId',
    header: 'Virtual private gateway',
    minWidth: COLUMN_WIDTHS.id,
    cell: (connection) => (
      <ResourceLink paths={virtualPrivateGatewayPaths} id={connection.virtualPrivateGatewayId} />
    ),
    sortingField: 'virtualPrivateGatewayId',
  },
  {
    id: 'transitGatewayId',
    header: 'Transit gateway',
    cell: (connection) => (
      <ResourceLink paths={transitGatewayPaths} id={connection.transitGatewayId} />
    ),
    sortingField: 'transitGatewayId',
  },
  {
    id: 'customerGatewayId',
    header: 'Customer gateway',
    minWidth: COLUMN_WIDTHS.id,
    cell: (connection) => (
      <ResourceLink paths={customerGatewayPaths} id={connection.customerGatewayId} />
    ),
    sortingField: 'customerGatewayId',
  },
  {
    id: 'customerGatewayAddress',
    header: 'Customer gateway address',
    minWidth: COLUMN_WIDTHS.address,
    cell: (connection) => formatValue(connection.customerGatewayAddress),
    sortingField: 'customerGatewayAddress',
  },
  { id: 'routing', header: 'Routing', cell: formatRouting },
  { id: 'type', header: 'Type', cell: (connection) => formatValue(connection.type) },
];

export function VpnConnectionListPage() {
  return (
    <VpcResourceList
      title="Site-to-Site VPN connections"
      resourceType="VPN connection"
      paths={vpnConnectionPaths}
      query={useVpnConnections()}
      columnDefinitions={COLUMNS}
      inlineEdit={useInlineNameEdit<VpnConnectionSummary>(
        'vpn-connections',
        (connection) => connection.vpnConnectionId,
      )}
      getId={(connection) => connection.vpnConnectionId}
      getTexts={(connection) => [
        connection.name,
        connection.state,
        connection.virtualPrivateGatewayId,
        connection.transitGatewayId,
        connection.customerGatewayId,
        connection.customerGatewayAddress,
      ]}
      actions={useVpnConnectionActions()}
    />
  );
}
