import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { formatValue } from '../../ec2/ec2-format';
import { BlocksTable } from '../components/BlocksTable';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { EmulatorLimitAlert } from '../components/EmulatorLimitAlert';
import { isGone } from '../components/gone-resource';
import { ResourceLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { formatYesNo } from '../vpc-format';
import {
  customerGatewayPaths,
  transitGatewayPaths,
  virtualPrivateGatewayPaths,
  vpnConnectionPaths,
} from '../vpc-paths';
import { TunnelDetailsTab } from './TunnelDetailsTab';
import { getNoStaticRoutesReason, useVpnConnectionActions } from './vpn-connection-actions';
import {
  formatOutsideIpAddressType,
  formatRouting,
  formatTunnelBandwidth,
} from './vpn-connection-format';
import { STATIC_ROUTES_SEGMENT, STATIC_ROUTES_TITLE } from './vpn-connection-pages';
import type { VpnConnectionDetail } from './vpn-connections-api';
import { useVpnConnection } from './vpn-connections-queries';

const ID_LABEL = 'VPN ID';

function StaticRoutesTab({ connection }: { connection: VpnConnectionDetail }) {
  const navigate = useNavigate();
  const editPath = vpnConnectionPaths.subpage(connection.vpnConnectionId, STATIC_ROUTES_SEGMENT);
  return (
    <BlocksTable
      title="Static routes"
      description="The networks behind the customer gateway."
      blocks={connection.staticRoutes}
      columns={[
        {
          id: 'prefix',
          header: 'IP prefixes',
          cell: (route) => route.destinationCidrBlock,
          isRowHeader: true,
        },
        { id: 'source', header: 'Source', cell: (route) => formatValue(route.source) },
        {
          id: 'state',
          header: 'State',
          cell: (route) => <VpcStateIndicator state={route.state} />,
        },
      ]}
      getKey={(route) => route.destinationCidrBlock}
      emptyTitle="No static routes"
      emptyDescription="Add the networks behind your customer gateway."
      actions={
        <Button disabled={isGone(connection)} onClick={() => navigate(editPath)}>
          {STATIC_ROUTES_TITLE}
        </Button>
      }
    />
  );
}

function VpnConnectionDetails({ connection }: { connection: VpnConnectionDetail }) {
  const { vpnConnectionId: id, insideIpVersion } = connection;
  const family = insideIpVersion === 'ipv6' ? 'IPv6' : 'IPv4';
  return (
    <SpaceBetween size="l">
      <EmulatorLimitAlert limit="vpn-connections" />
      <DetailsContainer
        items={[
          { label: ID_LABEL, value: <CopyableValue label={ID_LABEL} value={id} /> },
          { label: 'State', value: <VpcStateIndicator state={connection.state} /> },
          {
            label: 'Virtual private gateway',
            value: (
              <ResourceLink
                paths={virtualPrivateGatewayPaths}
                id={connection.virtualPrivateGatewayId}
              />
            ),
          },
          {
            label: 'Transit gateway',
            value: <ResourceLink paths={transitGatewayPaths} id={connection.transitGatewayId} />,
          },
          {
            label: 'Customer gateway',
            value: <ResourceLink paths={customerGatewayPaths} id={connection.customerGatewayId} />,
          },
          {
            label: 'Customer gateway address',
            value: formatValue(connection.customerGatewayAddress),
          },
          { label: 'Routing', value: formatRouting(connection) },
          { label: 'Type', value: formatValue(connection.type) },
          {
            label: `Local ${family} network CIDR`,
            value: formatValue(connection.localNetworkCidr),
          },
          {
            label: `Remote ${family} network CIDR`,
            value: formatValue(connection.remoteNetworkCidr),
          },
          { label: 'Tunnel inside IP version', value: family },
          {
            label: 'Outside IP address type',
            value: formatOutsideIpAddressType(connection.outsideIpAddressType),
          },
          {
            label: 'Tunnel bandwidth',
            value: formatTunnelBandwidth(connection.tunnelBandwidth),
          },
          { label: 'Acceleration enabled', value: formatYesNo(connection.enableAcceleration) },
          { label: 'Category', value: formatValue(connection.category) },
        ]}
      />
      <DetailTabs
        ariaLabel="VPN connection details tabs"
        tabs={[
          {
            id: 'tunnel-details',
            label: 'Tunnel details',
            content: <TunnelDetailsTab tunnels={connection.tunnels} />,
          },
          ...(getNoStaticRoutesReason(connection)
            ? []
            : [
                {
                  id: 'static-routes',
                  label: 'Static routes',
                  content: <StaticRoutesTab connection={connection} />,
                },
              ]),
          {
            id: 'tags',
            label: 'Tags',
            content: (
              <TagsTab resourceId={id} tags={connection.tags} invalidates={['vpn-connections']} />
            ),
          },
        ]}
      />
    </SpaceBetween>
  );
}

export function VpnConnectionDetailPage() {
  const { vpnConnectionId = '' } = useParams();
  const navigate = useNavigate();
  const connection = useVpnConnection(vpnConnectionId);
  const actions = useVpnConnectionActions(() => navigate(vpnConnectionPaths.list));
  return (
    <ResourceDetailLayout
      id={vpnConnectionId}
      resourceType="VPN connection"
      query={connection}
      listHref={vpnConnectionPaths.list}
      listTitle="Site-to-Site VPN connections"
      actions={<ResourceActions resource={connection.data} actions={actions} />}
    >
      {(details) => <VpnConnectionDetails connection={details} />}
    </ResourceDetailLayout>
  );
}
