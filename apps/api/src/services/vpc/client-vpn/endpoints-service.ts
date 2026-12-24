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
import { toBlockers, withDetail } from '../deletion-blockers.js';
import { editedList, type ListEdit } from '../list-edits.js';
import { assertUnchanged, completeChange } from '../stale-edits.js';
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

const CONNECTION_LOG_KEYS: ReadonlyArray<keyof ConnectionLog> = ['logGroupName', 'logStreamName'];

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

/** The input of a setting, or undefined for one that a change leaves out. */
function ifGiven<Value, Input>(
  value: Value | undefined,
  toInput: (value: Value) => Input,
): Input | undefined {
  return value === undefined ? undefined : toInput(value);
}

function toConnectionLogInput(log: ConnectionLog | null) {
  return {
    Enabled: log !== null,
    CloudwatchLogGroup: log?.logGroupName,
    CloudwatchLogStream: log?.logStreamName ?? undefined,
  };
}

/** The settings both calls take in the same form. EC2 keeps the ones that are left out. */
function toSharedInput(settings: Partial<Omit<ClientVpnSettings, 'dnsServers' | 'connectionLog'>>) {
  return {
    Description: settings.description,
    ServerCertificateArn: settings.serverCertificateArn,
    ClientConnectOptions: ifGiven(settings.clientConnectHandlerArn, (handlerArn) => ({
      Enabled: handlerArn !== null,
      LambdaFunctionArn: handlerArn ?? undefined,
    })),
    ClientLoginBannerOptions: ifGiven(settings.loginBanner, (banner) => ({
      Enabled: banner !== null,
      BannerText: banner ?? undefined,
    })),
    ClientRouteEnforcementOptions: ifGiven(settings.clientRouteEnforcement, (isEnforced) => ({
      Enforced: isEnforced,
    })),
    SplitTunnel: settings.splitTunnel,
    VpcId: settings.vpcId ?? undefined,
    // Without groups the VPC's default one is applied
    SecurityGroupIds: settings.securityGroupIds?.length ? settings.securityGroupIds : undefined,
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
      ConnectionLogOptions: toConnectionLogInput(input.connectionLog),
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
  { vpcId, securityGroupIds = [] }: { vpcId?: string | null; securityGroupIds?: string[] },
): Promise<void> {
  if (vpcId === undefined || vpcId === endpoint.vpcId) return;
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

/** The settings to change. EC2 keeps the ones that are left out. */
export interface ModifyClientVpnEndpointInput extends Partial<
  Omit<ClientVpnSettings, 'securityGroupIds' | 'dnsServers' | 'connectionLog'>
> {
  /** While connections are logged, the log group or the stream can change alone. */
  connectionLog?: Partial<ConnectionLog> | null;
  securityGroupIds?: ListEdit;
  /** `previous` holds the servers that the page showed when it opened. */
  dnsServers?: { servers: string[]; previous: string[] };
}

/** ModifyClientVpnEndpoint takes whole lists, so the edit is applied to what EC2 has now. */
export async function modifyClientVpnEndpoint(
  client: EC2Client,
  endpointId: string,
  {
    dnsServers,
    securityGroupIds: groupsEdit,
    connectionLog: logChange,
    ...settings
  }: ModifyClientVpnEndpointInput,
): Promise<void> {
  const saved = await describeEndpoint(client, endpointId);
  const endpoint = await withAppliedGroups(client, toClientVpnEndpointSummary(saved));
  if (dnsServers) {
    assertUnchanged(`The DNS servers of ${endpointId}`, endpoint.dnsServers, dnsServers.previous);
  }
  const connectionLog =
    logChange &&
    completeChange(
      `The connection log of ${endpointId}`,
      CONNECTION_LOG_KEYS,
      logChange,
      endpoint.connectionLog,
    );
  const { vpcId = endpoint.vpcId } = settings;
  const securityGroupIds = groupsEdit && editedList(endpoint.securityGroupIds, groupsEdit);
  if (securityGroupIds?.length === 0) {
    throw invalidInputError('Choose at least one security group.');
  }
  if (securityGroupIds && vpcId === null) throw invalidInputError('Security groups need a VPC.');
  await assertCanUseVpc(client, endpoint, { vpcId, securityGroupIds });
  await client.send(
    new ModifyClientVpnEndpointCommand({
      ...toSharedInput({ ...settings, securityGroupIds }),
      ClientVpnEndpointId: endpointId,
      ConnectionLogOptions: ifGiven(connectionLog, (log) => ({
        ...toConnectionLogInput(log),
        // The page does not show it, and EC2 turns it off when the call leaves it out
        IncludeAuthorizationPolicyContext: log
          ? saved.ConnectionLogOptions?.IncludeAuthorizationPolicyContext
          : undefined,
      })),
      DnsServers: ifGiven(dnsServers, ({ servers }) =>
        servers.length > 0 ? { Enabled: true, CustomDnsServers: servers } : { Enabled: false },
      ),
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
 * The target networks in a subnet or VPC, each with its endpoint. AWS keeps both places then;
 * the emulator deletes them and leaves the association behind.
 */
export async function listTargetNetworkBlockers(
  client: EC2Client,
  place: 'subnet' | 'VPC',
  { vpcId, subnetId }: { vpcId: string; subnetId?: string },
): Promise<string[]> {
  const endpoints = (await listClientVpnEndpoints(client)).filter(
    (endpoint) => endpoint.vpcId === vpcId && endpoint.state === AVAILABLE,
  );
  const names: string[] = [];
  for (const { clientVpnEndpointId } of endpoints) {
    for (const network of await listTargetNetworks(client, clientVpnEndpointId)) {
      if (subnetId !== undefined && network.subnetId !== subnetId) continue;
      names.push(withDetail(network.subnetId ?? network.associationId, clientVpnEndpointId));
    }
  }
  return toBlockers(`Disassociate the Client VPN target networks in this ${place} first`, names);
}
