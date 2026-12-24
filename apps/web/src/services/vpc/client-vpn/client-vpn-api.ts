import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import type { NameAndTagsInput } from '../components/CreateResourceForm';
import type { ListEdit } from '../components/list-edit';
import { createResourceApi } from '../resource-api';

export type ClientVpnIpAddressType = 'ipv4' | 'dual-stack';
export type ClientVpnTransportProtocol = 'udp' | 'tcp';

export interface ConnectionLog {
  logGroupName: string;
  logStreamName: string | null;
}

/** The settings that can change later. */
export interface ClientVpnSettings {
  description: string;
  serverCertificateArn: string;
  connectionLog: ConnectionLog | null;
  clientConnectHandlerArn: string | null;
  dnsServers: string[];
  splitTunnel: boolean;
  vpcId: string | null;
  securityGroupIds: string[];
  vpnPort: number;
  sessionTimeoutHours: number;
  disconnectOnSessionTimeout: boolean;
  loginBanner: string | null;
  clientRouteEnforcement: boolean;
}

export interface ClientVpnEndpointSummary extends ClientVpnSettings {
  clientVpnEndpointId: string;
  name: string | null;
  /** "pending-associate" without a target network, "available" with one, or "deleting". */
  state: string | null;
  dnsName: string | null;
  clientCidrBlock: string | null;
  endpointIpAddressType: string | null;
  trafficIpAddressType: string | null;
  transportProtocol: string | null;
  /** Set while mutual authentication is on. */
  clientCertificateArn: string | null;
  /** Set while federated authentication is on. */
  samlProviderArn: string | null;
  createdAt: string | null;
  tags: Ec2Tag[];
}

export interface StandardSetup extends ClientVpnSettings {
  setup: 'standard';
  clientCidrBlock: string;
  endpointIpAddressType: ClientVpnIpAddressType;
  trafficIpAddressType: ClientVpnIpAddressType;
  transportProtocol: ClientVpnTransportProtocol;
  clientCertificateArn: string | null;
  samlProviderArn: string | null;
}

/** An endpoint with default settings, target networks and a rule for all users. */
export interface QuickstartSetup {
  setup: 'quickstart';
  clientCidrBlock: string;
  vpcId: string;
  subnetIds: string[];
  serverCertificateArn: string;
}

/** The settings to change. The API keeps the ones that are left out, also inside the log. */
export interface ModifyClientVpnInput extends Partial<
  Omit<ClientVpnSettings, 'securityGroupIds' | 'dnsServers' | 'connectionLog'>
> {
  connectionLog?: Partial<ConnectionLog> | null;
  securityGroupIds?: ListEdit;
  /** `previous` is what the page showed when it opened: the API refuses the save when it changed. */
  dnsServers?: { servers: string[]; previous: string[] };
}

export type ClientVpnSetup = StandardSetup | QuickstartSetup;

export interface TargetNetwork {
  associationId: string;
  subnetId: string | null;
  vpcId: string | null;
  state: string | null;
  securityGroupIds: string[];
}

export interface ClientVpnRoute {
  destinationCidrBlock: string;
  /** A subnet ID, or "local". */
  targetSubnetId: string;
  type: string | null;
  /** "associate" for the route of a target network. */
  origin: string | null;
  state: string | null;
  description: string;
}

export interface AuthorizationRule {
  destinationCidrBlock: string;
  /** null when the rule is for all users. */
  accessGroupId: string | null;
  state: string | null;
  description: string;
}

export type RouteKey = Pick<ClientVpnRoute, 'destinationCidrBlock' | 'targetSubnetId'>;
export type RuleKey = Pick<AuthorizationRule, 'destinationCidrBlock' | 'accessGroupId'>;

const resourceApi = createResourceApi<ClientVpnEndpointSummary, ClientVpnSetup & NameAndTagsInput>({
  segment: 'client-vpn-endpoints',
  singular: 'clientVpnEndpoint',
  plural: 'clientVpnEndpoints',
});

const partPath = (endpointId: string, part: string) => `${resourceApi.pathOf(endpointId)}/${part}`;

export const clientVpnApi = {
  ...resourceApi,

  create: async ({
    setup,
    ...body
  }: ClientVpnSetup & NameAndTagsInput): Promise<ClientVpnEndpointSummary> => {
    const path = `/vpc/client-vpn-endpoints${setup === 'quickstart' ? '/quickstart' : ''}`;
    const { clientVpnEndpoint } = await request<{ clientVpnEndpoint: ClientVpnEndpointSummary }>(
      path,
      { method: 'POST', body },
    );
    return clientVpnEndpoint;
  },
  modify: (endpointId: string, input: ModifyClientVpnInput): Promise<void> =>
    request<void>(resourceApi.pathOf(endpointId), { method: 'PATCH', body: input }),
  getConfiguration: async (endpointId: string): Promise<string> =>
    (await request<{ clientConfiguration: string }>(partPath(endpointId, 'client-configuration')))
      .clientConfiguration,

  listTargetNetworks: async (endpointId: string): Promise<TargetNetwork[]> =>
    (await request<{ targetNetworks: TargetNetwork[] }>(partPath(endpointId, 'target-networks')))
      .targetNetworks,
  associate: (endpointId: string, subnetId: string): Promise<void> =>
    request<void>(partPath(endpointId, 'target-networks'), { method: 'POST', body: { subnetId } }),
  disassociate: (endpointId: string, associationId: string): Promise<void> =>
    request<void>(partPath(endpointId, `target-networks/${encodeURIComponent(associationId)}`), {
      method: 'DELETE',
    }),
  applySecurityGroups: (endpointId: string, securityGroupIds: ListEdit): Promise<void> =>
    request<void>(partPath(endpointId, 'security-groups'), {
      method: 'PUT',
      body: { securityGroupIds },
    }),

  listRoutes: async (endpointId: string): Promise<ClientVpnRoute[]> =>
    (await request<{ routes: ClientVpnRoute[] }>(partPath(endpointId, 'routes'))).routes,
  createRoute: (endpointId: string, route: RouteKey & { description: string }): Promise<void> =>
    request<void>(partPath(endpointId, 'routes'), { method: 'POST', body: route }),
  deleteRoute: (
    endpointId: string,
    { destinationCidrBlock, targetSubnetId }: RouteKey,
  ): Promise<void> => {
    const query = new URLSearchParams({ destinationCidrBlock, targetSubnetId }).toString();
    return request<void>(partPath(endpointId, `routes?${query}`), { method: 'DELETE' });
  },

  listRules: async (endpointId: string): Promise<AuthorizationRule[]> =>
    (
      await request<{ authorizationRules: AuthorizationRule[] }>(
        partPath(endpointId, 'authorization-rules'),
      )
    ).authorizationRules,
  addRule: (endpointId: string, rule: RuleKey & { description: string }): Promise<void> =>
    request<void>(partPath(endpointId, 'authorization-rules'), { method: 'POST', body: rule }),
  removeRule: (
    endpointId: string,
    { destinationCidrBlock, accessGroupId }: RuleKey,
  ): Promise<void> => {
    const query = new URLSearchParams({
      destinationCidrBlock,
      ...(accessGroupId === null ? {} : { accessGroupId }),
    }).toString();
    return request<void>(partPath(endpointId, `authorization-rules?${query}`), {
      method: 'DELETE',
    });
  },
};
