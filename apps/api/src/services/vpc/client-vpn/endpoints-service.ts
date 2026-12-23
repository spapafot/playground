import {
  type ClientVpnAuthenticationRequest,
  type ClientVpnEndpoint,
  CreateClientVpnEndpointCommand,
  DeleteClientVpnEndpointCommand,
  DescribeClientVpnEndpointsCommand,
  type EC2Client,
  type EndpointIpAddressType,
  ExportClientVpnClientConfigurationCommand,
  ModifyClientVpnEndpointCommand,
  paginateDescribeClientVpnEndpoints,
  type TrafficIpAddressType,
  type TransportProtocol,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { editedList, type ListEdit } from '../list-edits.js';
import { assertUnchanged } from '../stale-edits.js';
import { invalidInputError, notFoundError, VpcRequestError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import { assertClientCidrFitsVpc } from './client-cidr.js';
import { listTargetNetworks } from './target-networks-service.js';

/** The state while a target network is associated; without one it is "pending-associate". */
const AVAILABLE = 'available';

export interface ConnectionLog {
  logGroupName: string;
  logStreamName: string | null;
}

/** What the create and modify forms share. */
export interface ClientVpnSettings {
  description: string;
  serverCertificateArn: string;
  /** null while connections are not logged. */
  connectionLog: ConnectionLog | null;
  clientConnectHandlerArn: string | null;
  dnsServers: string[];
  splitTunnel: boolean;
  vpcId: string | null;
  securityGroupIds: string[];
  vpnPort: number;
  sessionTimeoutHours: number;
  disconnectOnSessionTimeout: boolean;
  /** The banner text, or null while the banner is off. */
  loginBanner: string | null;
  clientRouteEnforcement: boolean;
}

export interface CreateClientVpnEndpointInput extends ClientVpnSettings {
  name?: string;
  clientCidrBlock: string;
  endpointIpAddressType: EndpointIpAddressType;
  trafficIpAddressType: TrafficIpAddressType;
  transportProtocol: TransportProtocol;
  /** Turns mutual authentication on. */
  clientCertificateArn: string | null;
  /** Turns federated authentication on. */
  samlProviderArn: string | null;
  tags: Ec2Tag[];
}

export interface ClientVpnEndpointSummary extends ClientVpnSettings {
  clientVpnEndpointId: string;
  name: string | null;
  state: string | null;
  dnsName: string | null;
  clientCidrBlock: string | null;
  endpointIpAddressType: string | null;
  trafficIpAddressType: string | null;
  transportProtocol: string | null;
  clientCertificateArn: string | null;
  samlProviderArn: string | null;
  createdAt: string | null;
  tags: Ec2Tag[];
}

function toConnectionLog(options: ClientVpnEndpoint['ConnectionLogOptions']): ConnectionLog | null {
  if (!options?.Enabled || !options.CloudwatchLogGroup) return null;
  return {
    logGroupName: options.CloudwatchLogGroup,
    logStreamName: options.CloudwatchLogStream ?? null,
  };
}

function toClientVpnEndpointSummary(endpoint: ClientVpnEndpoint): ClientVpnEndpointSummary {
  const authentication = endpoint.AuthenticationOptions ?? [];
  const handler = endpoint.ClientConnectOptions;
  const banner = endpoint.ClientLoginBannerOptions;
  return {
    clientVpnEndpointId: endpoint.ClientVpnEndpointId ?? '',
    name: nameFromTags(endpoint.Tags),
    description: endpoint.Description ?? '',
    state: endpoint.Status?.Code ?? null,
    dnsName: endpoint.DnsName ?? null,
    clientCidrBlock: endpoint.ClientCidrBlock ?? null,
    endpointIpAddressType: endpoint.EndpointIpAddressType ?? null,
    trafficIpAddressType: endpoint.TrafficIpAddressType ?? null,
    vpcId: endpoint.VpcId ?? null,
    securityGroupIds: endpoint.SecurityGroupIds ?? [],
    serverCertificateArn: endpoint.ServerCertificateArn ?? '',
    clientCertificateArn:
      authentication.find((option) => option.MutualAuthentication)?.MutualAuthentication
        ?.ClientRootCertificateChain ?? null,
    samlProviderArn:
      authentication.find((option) => option.FederatedAuthentication)?.FederatedAuthentication
        ?.SamlProviderArn ?? null,
    connectionLog: toConnectionLog(endpoint.ConnectionLogOptions),
    clientConnectHandlerArn: (handler?.Enabled && handler.LambdaFunctionArn) || null,
    dnsServers: endpoint.DnsServers ?? [],
    transportProtocol: endpoint.TransportProtocol ?? null,
    vpnPort: endpoint.VpnPort ?? 0,
    splitTunnel: endpoint.SplitTunnel ?? false,
    sessionTimeoutHours: endpoint.SessionTimeoutHours ?? 0,
    disconnectOnSessionTimeout: endpoint.DisconnectOnSessionTimeout ?? false,
    loginBanner: (banner?.Enabled && banner.BannerText) || null,
    clientRouteEnforcement: endpoint.ClientRouteEnforcementOptions?.Enforced ?? false,
    createdAt: endpoint.CreationTime ?? null,
    tags: toTags(endpoint.Tags),
  };
}

export async function listClientVpnEndpoints(
  client: EC2Client,
): Promise<ClientVpnEndpointSummary[]> {
  const endpoints = await collect(
    paginateDescribeClientVpnEndpoints({ client }, {}),
    (page) => page.ClientVpnEndpoints,
  );
  return endpoints.map(toClientVpnEndpointSummary);
}

async function describeEndpoint(client: EC2Client, endpointId: string): Promise<ClientVpnEndpoint> {
  const { ClientVpnEndpoints } = await client.send(
    new DescribeClientVpnEndpointsCommand({ ClientVpnEndpointIds: [endpointId] }),
  );
  const endpoint = ClientVpnEndpoints?.[0];
  if (!endpoint) {
    throw notFoundError('InvalidClientVpnEndpointId.NotFound', 'Client VPN endpoint', endpointId);
  }
  return endpoint;
}

/**
 * The VPC's default security group, which the first target network applies, shows only on the
 * target network, so it is read from there.
 */
async function withAppliedGroups(
  client: EC2Client,
  endpoint: ClientVpnEndpointSummary,
): Promise<ClientVpnEndpointSummary> {
  if (endpoint.state !== AVAILABLE || endpoint.securityGroupIds.length > 0) return endpoint;
  const [network] = await listTargetNetworks(client, endpoint.clientVpnEndpointId);
  return { ...endpoint, securityGroupIds: network?.securityGroupIds ?? [] };
}

export async function getClientVpnEndpoint(
  client: EC2Client,
  endpointId: string,
): Promise<ClientVpnEndpointSummary> {
  return withAppliedGroups(
    client,
    toClientVpnEndpointSummary(await describeEndpoint(client, endpointId)),
  );
}

/** The settings both calls take in the same form. */
function toSharedInput(settings: ClientVpnSettings) {
  const { connectionLog, clientConnectHandlerArn, loginBanner, securityGroupIds } = settings;
  return {
    Description: settings.description,
    ServerCertificateArn: settings.serverCertificateArn,
    ConnectionLogOptions: {
      Enabled: connectionLog !== null,
      CloudwatchLogGroup: connectionLog?.logGroupName,
      CloudwatchLogStream: connectionLog?.logStreamName ?? undefined,
    },
    ClientConnectOptions: {
      Enabled: clientConnectHandlerArn !== null,
      LambdaFunctionArn: clientConnectHandlerArn ?? undefined,
    },
    ClientLoginBannerOptions: {
      Enabled: loginBanner !== null,
      BannerText: loginBanner ?? undefined,
    },
    ClientRouteEnforcementOptions: { Enforced: settings.clientRouteEnforcement },
    SplitTunnel: settings.splitTunnel,
    VpcId: settings.vpcId ?? undefined,
    // Without groups the VPC's default one is applied
    SecurityGroupIds: securityGroupIds.length > 0 ? securityGroupIds : undefined,
    VpnPort: settings.vpnPort,
    SessionTimeoutHours: settings.sessionTimeoutHours,
    DisconnectOnSessionTimeout: settings.disconnectOnSessionTimeout,
  };
}

function toAuthenticationOptions({
  clientCertificateArn,
  samlProviderArn,
}: CreateClientVpnEndpointInput): ClientVpnAuthenticationRequest[] {
  return [
    ...(clientCertificateArn
      ? [
          {
            Type: 'certificate-authentication' as const,
            MutualAuthentication: { ClientRootCertificateChainArn: clientCertificateArn },
          },
        ]
      : []),
    ...(samlProviderArn
      ? [
          {
            Type: 'federated-authentication' as const,
            FederatedAuthentication: { SAMLProviderArn: samlProviderArn },
          },
        ]
      : []),
  ];
}

export async function createClientVpnEndpoint(
  client: EC2Client,
  input: CreateClientVpnEndpointInput,
): Promise<ClientVpnEndpointSummary> {
  if (input.vpcId) await assertClientCidrFitsVpc(client, input.clientCidrBlock, input.vpcId);
  const { ClientVpnEndpointId: endpointId } = await client.send(
    new CreateClientVpnEndpointCommand({
      ...toSharedInput(input),
      Description: input.description || undefined,
      ClientCidrBlock: input.clientCidrBlock,
      EndpointIpAddressType: input.endpointIpAddressType,
      TrafficIpAddressType: input.trafficIpAddressType,
      TransportProtocol: input.transportProtocol,
      DnsServers: input.dnsServers.length > 0 ? input.dnsServers : undefined,
      AuthenticationOptions: toAuthenticationOptions(input),
      TagSpecifications: nameTagSpecifications('client-vpn-endpoint', input.name, input.tags),
    }),
  );
  if (!endpointId) throw new Error('CreateClientVpnEndpoint returned no endpoint.');
  return toClientVpnEndpointSummary(await describeEndpoint(client, endpointId));
}

/** The emulator moves an endpoint away from its target networks, and keeps the old groups. */
async function assertCanUseVpc(
  client: EC2Client,
  endpoint: ClientVpnEndpointSummary,
  { vpcId, securityGroupIds }: ClientVpnSettings,
): Promise<void> {
  if (vpcId === endpoint.vpcId) return;
  if (vpcId === null)
    throw invalidInputError('The VPC of an endpoint can be changed, not removed.');
  if (endpoint.state === AVAILABLE) {
    throw new VpcRequestError(
      'DependencyViolation',
      'Disassociate the target networks before you change the VPC.',
    );
  }
  if (securityGroupIds.length === 0) {
    throw invalidInputError('Choose at least one security group of the VPC.');
  }
  await assertClientCidrFitsVpc(client, endpoint.clientCidrBlock ?? '', vpcId);
}

export interface ModifyClientVpnEndpointInput extends Omit<ClientVpnSettings, 'securityGroupIds'> {
  securityGroupIds: ListEdit;
  /** The servers that the page showed when it opened. */
  previousDnsServers: string[];
}

/** ModifyClientVpnEndpoint takes whole lists, so the edit is applied to what EC2 has now. */
export async function modifyClientVpnEndpoint(
  client: EC2Client,
  endpointId: string,
  input: ModifyClientVpnEndpointInput,
): Promise<void> {
  const saved = await describeEndpoint(client, endpointId);
  const endpoint = await withAppliedGroups(client, toClientVpnEndpointSummary(saved));
  const { previousDnsServers, ...shown } = input;
  assertUnchanged(`The DNS servers of ${endpointId}`, endpoint.dnsServers, previousDnsServers);
  const securityGroupIds = editedList(endpoint.securityGroupIds, input.securityGroupIds);
  const settings: ClientVpnSettings = { ...shown, securityGroupIds };
  if (settings.vpcId === null && securityGroupIds.length > 0) {
    throw invalidInputError('Security groups need a VPC.');
  }
  await assertCanUseVpc(client, endpoint, settings);
  const { dnsServers } = settings;
  const sharedInput = toSharedInput(settings);
  await client.send(
    new ModifyClientVpnEndpointCommand({
      ...sharedInput,
      ClientVpnEndpointId: endpointId,
      ConnectionLogOptions: {
        ...sharedInput.ConnectionLogOptions,
        // The page does not show it, and EC2 turns it off when the call leaves it out
        IncludeAuthorizationPolicyContext: settings.connectionLog
          ? saved.ConnectionLogOptions?.IncludeAuthorizationPolicyContext
          : undefined,
      },
      DnsServers:
        dnsServers.length > 0
          ? { Enabled: true, CustomDnsServers: dnsServers }
          : { Enabled: false },
    }),
  );
}

export async function deleteClientVpnEndpoint(
  client: EC2Client,
  endpointId: string,
): Promise<void> {
  await client.send(new DeleteClientVpnEndpointCommand({ ClientVpnEndpointId: endpointId }));
}

/** The OpenVPN configuration file for the clients. */
export async function exportClientConfiguration(
  client: EC2Client,
  endpointId: string,
): Promise<string> {
  const { ClientConfiguration = '' } = await client.send(
    new ExportClientVpnClientConfigurationCommand({ ClientVpnEndpointId: endpointId }),
  );
  return ClientConfiguration;
}

/**
 * Throws while a subnet or VPC has a target network. AWS keeps both then; the emulator deletes
 * them and leaves the association behind.
 */
export async function assertNoClientVpnTargetNetworks(
  client: EC2Client,
  place: 'subnet' | 'VPC',
  { vpcId, subnetId }: { vpcId: string; subnetId?: string },
): Promise<void> {
  const endpoints = (await listClientVpnEndpoints(client)).filter(
    (endpoint) => endpoint.vpcId === vpcId && endpoint.state === AVAILABLE,
  );
  for (const { clientVpnEndpointId } of endpoints) {
    const networks = await listTargetNetworks(client, clientVpnEndpointId);
    if (networks.some((network) => subnetId === undefined || network.subnetId === subnetId)) {
      throw new VpcRequestError(
        'DependencyViolation',
        `Disassociate the Client VPN target networks in this ${place} first.`,
      );
    }
  }
}
