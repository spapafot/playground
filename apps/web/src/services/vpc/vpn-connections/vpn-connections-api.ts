import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import type { CustomerGatewaySettings } from '../customer-gateways/customer-gateways-api';
import { createResourceApi } from '../resource-api';

export type InsideIpVersion = 'ipv4' | 'ipv6';

export type OutsideIpAddressType = 'PublicIpv4' | 'Ipv6';
export type TunnelBandwidth = 'standard' | 'large';

/** A log of a tunnel in CloudWatch Logs. */
export interface TunnelLog {
  logGroupArn: string;
  outputFormat: string;
}

/** The options of one tunnel. EC2 picks every value that is left out at creation. */
export interface TunnelSettings {
  insideCidr?: string;
  preSharedKey?: string;
  phase1EncryptionAlgorithms?: string[];
  phase2EncryptionAlgorithms?: string[];
  phase1IntegrityAlgorithms?: string[];
  phase2IntegrityAlgorithms?: string[];
  phase1DhGroupNumbers?: number[];
  phase2DhGroupNumbers?: number[];
  ikeVersions?: string[];
  phase1LifetimeSeconds?: number;
  phase2LifetimeSeconds?: number;
  rekeyMarginTimeSeconds?: number;
  rekeyFuzzPercentage?: number;
  replayWindowSize?: number;
  dpdTimeoutSeconds?: number;
  dpdTimeoutAction?: string;
  startupAction?: string;
  enableLifecycleControl?: boolean;
  /** null while the log is off. */
  activityLog?: TunnelLog | null;
  bgpLog?: TunnelLog | null;
}

type TunnelLogKey = 'activityLog' | 'bgpLog';

/** The options to change. The API keeps the ones that are left out, also inside a log. */
export type TunnelChange = Omit<TunnelSettings, TunnelLogKey> &
  Partial<Record<TunnelLogKey, Partial<TunnelLog> | null>>;

export interface VpnTunnel {
  outsideIpAddress: string;
  settings: TunnelSettings;
  status: string | null;
  statusMessage: string | null;
  lastStatusChange: string | null;
  certificateArn: string | null;
  acceptedRouteCount: number;
}

export interface VpnStaticRoute {
  destinationCidrBlock: string;
  source: string | null;
  state: string | null;
}

/** Mirrors VpnConnectionSummary of /api/vpc/vpn-connections. */
export interface VpnConnectionSummary {
  vpnConnectionId: string;
  name: string | null;
  state: string | null;
  virtualPrivateGatewayId: string | null;
  transitGatewayId: string | null;
  customerGatewayId: string | null;
  customerGatewayAddress: string | null;
  /** Whether the tunnels authenticate with certificates instead of pre-shared keys. */
  usesCertificate: boolean;
  staticRoutesOnly: boolean;
  type: string | null;
  tags: Ec2Tag[];
}

/** One connection with its options, tunnels and static routes. The list leaves them out. */
export interface VpnConnectionDetail extends VpnConnectionSummary {
  category: string | null;
  insideIpVersion: InsideIpVersion;
  /** Also "PrivateIpv4", for a connection that was made with another tool. */
  outsideIpAddressType: string | null;
  tunnelBandwidth: string | null;
  localNetworkCidr: string | null;
  remoteNetworkCidr: string | null;
  enableAcceleration: boolean;
  tunnels: VpnTunnel[];
  staticRoutes: VpnStaticRoute[];
}

export interface VpnNetworkCidrs {
  localNetworkCidr: string;
  remoteNetworkCidr: string;
}

export type VpnTargetGateway = { virtualPrivateGatewayId: string } | { transitGatewayId: string };

/** The request without the name and the tags. */
export interface VpnConnectionSettings extends VpnNetworkCidrs {
  target: VpnTargetGateway;
  customerGateway: { id: string } | CustomerGatewaySettings;
  staticRoutesOnly: boolean;
  staticRoutes: string[];
  insideIpVersion: InsideIpVersion;
  outsideIpAddressType: OutsideIpAddressType;
  tunnelBandwidth: TunnelBandwidth;
  enableAcceleration: boolean;
  tunnels: TunnelSettings[];
}

export interface CreateVpnConnectionInput extends VpnConnectionSettings {
  name?: string;
  tags: Ec2Tag[];
}

/** The options to change. The API keeps the ones that are left out. */
export interface ConnectionOptionsInput extends Partial<VpnNetworkCidrs> {
  /** Only for a transit gateway. */
  tunnelBandwidth?: TunnelBandwidth;
}

export interface SaveStaticRoutesInput {
  connectionId: string;
  cidrBlocks: string[];
  /** What the page showed when it opened: the API refuses the save when the routes changed. */
  previousCidrBlocks: string[];
}

const summaries = createResourceApi<VpnConnectionSummary, CreateVpnConnectionInput>({
  segment: 'vpn-connections',
  singular: 'vpnConnection',
  plural: 'vpnConnections',
});

const { pathOf } = summaries;

export const vpnConnectionsApi = {
  ...summaries,
  getDetail: async (connectionId: string): Promise<VpnConnectionDetail> =>
    (await request<{ vpnConnection: VpnConnectionDetail }>(pathOf(connectionId))).vpnConnection,
  getConfiguration: async (connectionId: string): Promise<string> =>
    (await request<{ configuration: string }>(`${pathOf(connectionId)}/configuration`))
      .configuration,
  saveStaticRoutes: ({ connectionId, ...body }: SaveStaticRoutesInput) =>
    request<void>(`${pathOf(connectionId)}/static-routes`, { method: 'PUT', body }),
  updateOptions: (connectionId: string, options: ConnectionOptionsInput) =>
    request<void>(`${pathOf(connectionId)}/options`, { method: 'PATCH', body: options }),
  renewTunnelCertificate: (input: { connectionId: string; outsideIpAddress: string }) =>
    request<void>(
      `${pathOf(input.connectionId)}/tunnels/${encodeURIComponent(input.outsideIpAddress)}/certificate`,
      { method: 'POST' },
    ),
  updateTunnel: (connectionId: string, outsideIpAddress: string, change: TunnelChange) =>
    request<void>(`${pathOf(connectionId)}/tunnels/${encodeURIComponent(outsideIpAddress)}`, {
      method: 'PATCH',
      body: change,
    }),
};
