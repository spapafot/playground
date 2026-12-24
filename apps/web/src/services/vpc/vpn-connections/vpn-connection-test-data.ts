import type { CustomerGatewaySummary } from '../customer-gateways/customer-gateways-api';
import type { VirtualPrivateGatewaySummary } from '../virtual-private-gateways/virtual-private-gateways-api';
import { DEFAULT_TUNNEL, toTunnelSettings } from './tunnel-form';
import type { VpnConnectionDetail } from './vpn-connections-api';

export const CONNECTIONS_API = '/api/vpc/vpn-connections';
export const CONNECTION_ID = 'vpn-0aaa';
export const CONNECTION_API = `${CONNECTIONS_API}/${CONNECTION_ID}`;
export const PRE_SHARED_KEY = 'example_key_1';
export const FIRST_TUNNEL_ADDRESS = '203.0.113.1';
export const SECOND_TUNNEL_ADDRESS = '203.0.113.2';

export const CUSTOMER_GATEWAY: CustomerGatewaySummary = {
  customerGatewayId: 'cgw-0aaa',
  name: 'office',
  state: 'available',
  type: 'ipsec.1',
  bgpAsn: '65010',
  ipAddress: '198.51.100.10',
  certificateArn: null,
  deviceName: null,
  tags: [],
};

export const VIRTUAL_PRIVATE_GATEWAY: VirtualPrivateGatewaySummary = {
  virtualPrivateGatewayId: 'vgw-0aaa',
  name: 'hub',
  state: 'available',
  type: 'ipsec.1',
  vpcId: null,
  attachmentState: 'detached',
  amazonSideAsn: 64512,
  tags: [],
};

function tunnel(outsideIpAddress: string, insideCidr: string): VpnConnectionDetail['tunnels'][0] {
  return {
    outsideIpAddress,
    settings: toTunnelSettings({ ...DEFAULT_TUNNEL, insideCidr, preSharedKey: PRE_SHARED_KEY }),
    status: 'DOWN',
    statusMessage: 'IPSEC IS DOWN',
    lastStatusChange: null,
    certificateArn: null,
    acceptedRouteCount: 0,
  };
}

export function vpnConnection(overrides: Partial<VpnConnectionDetail> = {}): VpnConnectionDetail {
  return {
    vpnConnectionId: CONNECTION_ID,
    name: 'office-link',
    state: 'available',
    virtualPrivateGatewayId: VIRTUAL_PRIVATE_GATEWAY.virtualPrivateGatewayId,
    transitGatewayId: null,
    customerGatewayId: CUSTOMER_GATEWAY.customerGatewayId,
    customerGatewayAddress: CUSTOMER_GATEWAY.ipAddress,
    usesCertificate: false,
    staticRoutesOnly: true,
    type: 'ipsec.1',
    category: 'VPN',
    insideIpVersion: 'ipv4',
    outsideIpAddressType: 'PublicIpv4',
    tunnelBandwidth: 'standard',
    localNetworkCidr: '0.0.0.0/0',
    remoteNetworkCidr: '0.0.0.0/0',
    enableAcceleration: false,
    tunnels: [
      tunnel(FIRST_TUNNEL_ADDRESS, '169.254.10.0/30'),
      tunnel(SECOND_TUNNEL_ADDRESS, '169.254.11.0/30'),
    ],
    staticRoutes: [{ destinationCidrBlock: '192.168.0.0/24', source: null, state: 'available' }],
    tags: [{ key: 'Name', value: 'office-link' }],
    ...overrides,
  };
}
