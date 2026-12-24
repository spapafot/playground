import {
  CreateVpnConnectionCommand,
  CreateVpnConnectionRouteCommand,
  DeleteVpnConnectionCommand,
  DeleteVpnConnectionRouteCommand,
  DescribeVpnConnectionsCommand,
  type EC2Client,
  GatewayType,
  ModifyVpnConnectionOptionsCommand,
  ModifyVpnTunnelCertificateCommand,
  ModifyVpnTunnelOptionsCommand,
  type TunnelOption,
  type VpnConnection,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import {
  createCustomerGateway,
  type CreateCustomerGatewayInput,
  type CustomerGatewaySummary,
  deleteCustomerGateway,
  listCustomerGateways,
} from '../customer-gateways/customer-gateways-service.js';
import { applyAllOrNothing } from '../all-or-nothing.js';
import { assertUnchanged } from '../stale-edits.js';
import { invalidInputError, notFoundError, VpcRequestError } from '../vpc-errors.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import {
  completeTunnelChange,
  type InsideIpVersion,
  toTunnelSpecification,
  toVpnTunnel,
  type TunnelChange,
  type TunnelSettings,
  type VpnTunnel,
} from './tunnel-options.js';

const GONE_STATES: ReadonlySet<string | undefined> = new Set(['deleting', 'deleted']);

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

export interface VpnStaticRoute {
  destinationCidrBlock: string;
  source: string | null;
  state: string | null;
}

/** "PrivateIpv4" needs a Direct Connect attachment, which Playground does not make. */
export const OUTSIDE_IP_ADDRESS_TYPES = ['PublicIpv4', 'Ipv6'] as const;
export type OutsideIpAddressType = (typeof OUTSIDE_IP_ADDRESS_TYPES)[number];
export const TUNNEL_BANDWIDTHS = ['standard', 'large'] as const;
export type VpnTunnelBandwidth = (typeof TUNNEL_BANDWIDTHS)[number];

export interface VpnConnectionDetail extends VpnConnectionSummary {
  category: string | null;
  insideIpVersion: InsideIpVersion;
  outsideIpAddressType: string | null;
  tunnelBandwidth: string | null;
  localNetworkCidr: string | null;
  remoteNetworkCidr: string | null;
  enableAcceleration: boolean;
  tunnels: VpnTunnel[];
  staticRoutes: VpnStaticRoute[];
}

export interface VpnNetworkCidrs {
  localNetworkCidr?: string;
  remoteNetworkCidr?: string;
}

export type VpnTargetGateway = { virtualPrivateGatewayId: string } | { transitGatewayId: string };

export interface CreateVpnConnectionInput extends VpnNetworkCidrs {
  name?: string;
  target: VpnTargetGateway;
  /** An existing gateway, or the settings of a new one. */
  customerGateway: { id: string } | Omit<CreateCustomerGatewayInput, 'name' | 'tags'>;
  staticRoutesOnly: boolean;
  /** Static routing on a virtual private gateway only. */
  staticRoutes: string[];
  insideIpVersion: InsideIpVersion;
  outsideIpAddressType: OutsideIpAddressType;
  tunnelBandwidth: VpnTunnelBandwidth;
  enableAcceleration: boolean;
  tunnels: TunnelSettings[];
  tags: Ec2Tag[];
}

type CustomerGatewaysById = ReadonlyMap<string, CustomerGatewaySummary>;

function toSummary(
  connection: VpnConnection,
  customerGateways: CustomerGatewaysById,
): VpnConnectionSummary {
  const customerGatewayId = connection.CustomerGatewayId ?? null;
  const customerGateway = customerGateways.get(customerGatewayId ?? '');
  return {
    vpnConnectionId: connection.VpnConnectionId ?? '',
    name: nameFromTags(connection.Tags),
    state: connection.State ?? null,
    virtualPrivateGatewayId: connection.VpnGatewayId ?? null,
    transitGatewayId: connection.TransitGatewayId ?? null,
    customerGatewayId,
    customerGatewayAddress: customerGateway?.ipAddress ?? null,
    usesCertificate: Boolean(customerGateway?.certificateArn),
    staticRoutesOnly: connection.Options?.StaticRoutesOnly ?? false,
    type: connection.Type ?? null,
    tags: toTags(connection.Tags),
  };
}

function insideIpVersionOf(connection: VpnConnection): InsideIpVersion {
  return connection.Options?.TunnelInsideIpVersion === 'ipv6' ? 'ipv6' : 'ipv4';
}

function toDetail(
  connection: VpnConnection,
  customerGateways: CustomerGatewaysById,
): VpnConnectionDetail {
  const options = connection.Options;
  return {
    ...toSummary(connection, customerGateways),
    category: connection.Category ?? null,
    insideIpVersion: insideIpVersionOf(connection),
    outsideIpAddressType: options?.OutsideIpAddressType ?? null,
    tunnelBandwidth: options?.TunnelBandwidth ?? null,
    localNetworkCidr: options?.LocalIpv4NetworkCidr ?? options?.LocalIpv6NetworkCidr ?? null,
    remoteNetworkCidr: options?.RemoteIpv4NetworkCidr ?? options?.RemoteIpv6NetworkCidr ?? null,
    enableAcceleration: options?.EnableAcceleration ?? false,
    tunnels: (options?.TunnelOptions ?? []).map((tunnel) =>
      toVpnTunnel(tunnel, connection.VgwTelemetry ?? []),
    ),
    staticRoutes: (connection.Routes ?? [])
      .filter((route) => !GONE_STATES.has(route.State))
      .map((route) => ({
        destinationCidrBlock: route.DestinationCidrBlock ?? '',
        source: route.Source ?? null,
        state: route.State ?? null,
      })),
  };
}

async function readCustomerGateways(client: EC2Client): Promise<CustomerGatewaysById> {
  const gateways = await listCustomerGateways(client);
  return new Map(gateways.map((gateway) => [gateway.customerGatewayId, gateway]));
}

/** Deleted connections stay listed. DescribeVpnConnections has no pages. */
export async function listVpnConnections(client: EC2Client): Promise<VpnConnectionSummary[]> {
  const [{ VpnConnections: connections = [] }, customerGateways] = await Promise.all([
    client.send(new DescribeVpnConnectionsCommand({})),
    readCustomerGateways(client),
  ]);
  return connections.map((connection) => toSummary(connection, customerGateways));
}

/** A filter, because a missing ID answers an error whose name does not say "not found". */
async function describeVpnConnection(
  client: EC2Client,
  connectionId: string,
): Promise<VpnConnection> {
  const output = await client.send(
    new DescribeVpnConnectionsCommand({
      Filters: [{ Name: 'vpn-connection-id', Values: [connectionId] }],
    }),
  );
  const connection = output.VpnConnections?.[0];
  if (!connection) {
    throw notFoundError('InvalidVpnConnectionID.NotFound', 'VPN connection', connectionId);
  }
  return connection;
}

export async function getVpnConnection(
  client: EC2Client,
  connectionId: string,
): Promise<VpnConnectionDetail> {
  const [connection, customerGateways] = await Promise.all([
    describeVpnConnection(client, connectionId),
    readCustomerGateways(client),
  ]);
  return toDetail(connection, customerGateways);
}

/** The XML file of the connection for the customer's device, with the pre-shared keys. */
export async function getVpnConfiguration(
  client: EC2Client,
  connectionId: string,
): Promise<string> {
  const { CustomerGatewayConfiguration: configuration } = await describeVpnConnection(
    client,
    connectionId,
  );
  if (!configuration) {
    throw new VpcRequestError(
      'IncorrectState',
      `The VPN connection ${connectionId} has no configuration. A deleted connection loses it.`,
    );
  }
  return configuration;
}

/** EC2 answers a second connection between the same gateways with the first one. */
async function assertNoConnectionBetween(
  client: EC2Client,
  target: VpnTargetGateway,
  customerGatewayId: string,
): Promise<void> {
  const connections = await listVpnConnections(client);
  const existing = connections.find(
    (connection) =>
      !GONE_STATES.has(connection.state ?? undefined) &&
      connection.customerGatewayId === customerGatewayId &&
      ('transitGatewayId' in target
        ? connection.transitGatewayId === target.transitGatewayId
        : connection.virtualPrivateGatewayId === target.virtualPrivateGatewayId),
  );
  if (existing) {
    throw new VpcRequestError(
      'VpnConnectionAlreadyExists',
      `The VPN connection ${existing.vpnConnectionId} already runs between these gateways.`,
    );
  }
}

function assertBandwidthFits(tunnelBandwidth: string | undefined, hasTransitGateway: boolean) {
  if (tunnelBandwidth === 'large' && !hasTransitGateway) {
    throw invalidInputError('Large tunnel bandwidth needs a transit gateway.');
  }
}

/** The emulator connects a device to tunnel endpoints of the other address family. AWS refuses. */
function assertAddressFamiliesFit(
  customerGatewayAddress: string | null | undefined,
  { target, outsideIpAddressType }: CreateVpnConnectionInput,
): void {
  // A gateway with a certificate can come without an address
  if (!customerGatewayAddress) return;
  const isIpv6 = customerGatewayAddress.includes(':');
  if (isIpv6 && !('transitGatewayId' in target)) {
    throw invalidInputError('A customer gateway with an IPv6 address needs a transit gateway.');
  }
  if (isIpv6 === (outsideIpAddressType === 'Ipv6')) return;
  throw invalidInputError(
    isIpv6
      ? 'The customer gateway has an IPv6 address. Choose IPv6 as the outside IP address type.'
      : 'The outside IP address type IPv6 needs a customer gateway with an IPv6 address.',
  );
}

/** Best effort: the error of the step that failed matters more than one of the clean-up. */
async function cleanUpQuietly(cleanUp: () => Promise<unknown>): Promise<void> {
  try {
    await cleanUp();
  } catch {
    // The original error is thrown by the caller
  }
}

const INSIDE_CIDR_IN_USE =
  /Value \(([^)]+)\) for parameter tunnelInside(?:Ipv6)?Cidr is invalid.*no other VPN tunnel/s;

/** Tells the block that another tunnel has, which the emulator reports like a wrong value. */
async function withInsideCidrCheck<Output>(request: Promise<Output>): Promise<Output> {
  try {
    return await request;
  } catch (error) {
    const block = error instanceof Error && INSIDE_CIDR_IN_USE.exec(error.message)?.[1];
    if (!block) throw error;
    throw new VpcRequestError(
      'TUNNEL_INSIDE_CIDR_IN_USE',
      `Another VPN tunnel has the inside CIDR block ${block}. The tunnels of deleted connections keep their blocks.`,
    );
  }
}

async function startConnection(
  client: EC2Client,
  input: CreateVpnConnectionInput,
  customerGatewayId: string,
): Promise<string> {
  const isIpv6 = input.insideIpVersion === 'ipv6';
  const output = await withInsideCidrCheck(
    client.send(
      new CreateVpnConnectionCommand({
        Type: GatewayType.ipsec_1,
        CustomerGatewayId: customerGatewayId,
        ...('transitGatewayId' in input.target
          ? { TransitGatewayId: input.target.transitGatewayId }
          : { VpnGatewayId: input.target.virtualPrivateGatewayId }),
        Options: {
          StaticRoutesOnly: input.staticRoutesOnly,
          EnableAcceleration: input.enableAcceleration || undefined,
          TunnelInsideIpVersion: input.insideIpVersion,
          OutsideIpAddressType: input.outsideIpAddressType,
          TunnelBandwidth: input.tunnelBandwidth,
          ...(isIpv6
            ? {
                LocalIpv6NetworkCidr: input.localNetworkCidr,
                RemoteIpv6NetworkCidr: input.remoteNetworkCidr,
              }
            : {
                LocalIpv4NetworkCidr: input.localNetworkCidr,
                RemoteIpv4NetworkCidr: input.remoteNetworkCidr,
              }),
          TunnelOptions: input.tunnels.map((tunnel) =>
            toTunnelSpecification(tunnel, input.insideIpVersion),
          ),
        },
        TagSpecifications: nameTagSpecifications('vpn-connection', input.name, input.tags),
      }),
    ),
  );
  const connectionId = output.VpnConnection?.VpnConnectionId;
  if (!connectionId) throw new Error('CreateVpnConnection returned no connection.');
  try {
    for (const cidr of input.staticRoutes) await addStaticRoute(client, connectionId, cidr);
  } catch (error) {
    await cleanUpQuietly(() => deleteVpnConnection(client, connectionId));
    throw error;
  }
  return connectionId;
}

/**
 * A new customer gateway goes again when the connection fails, so nothing is left behind.
 * createCustomerGateway refuses the settings of an existing gateway, so only a new one can go.
 */
export async function createVpnConnection(
  client: EC2Client,
  input: CreateVpnConnectionInput,
): Promise<VpnConnectionDetail> {
  const { customerGateway, target } = input;
  assertBandwidthFits(input.tunnelBandwidth, 'transitGatewayId' in target);
  if ('id' in customerGateway) {
    const gateway = (await readCustomerGateways(client)).get(customerGateway.id);
    assertAddressFamiliesFit(gateway?.ipAddress, input);
    await assertNoConnectionBetween(client, target, customerGateway.id);
    const connectionId = await startConnection(client, input, customerGateway.id);
    return getVpnConnection(client, connectionId);
  }
  assertAddressFamiliesFit(customerGateway.ipAddress, input);
  const { customerGatewayId } = await createCustomerGateway(client, {
    ...customerGateway,
    tags: [],
  });
  let connectionId: string;
  try {
    connectionId = await startConnection(client, input, customerGatewayId);
  } catch (error) {
    await cleanUpQuietly(() => deleteCustomerGateway(client, customerGatewayId));
    throw error;
  }
  // Outside the try: the connection runs now, so a failed read must not take its gateway away
  return getVpnConnection(client, connectionId);
}

async function addStaticRoute(client: EC2Client, connectionId: string, cidr: string) {
  await client.send(
    new CreateVpnConnectionRouteCommand({
      VpnConnectionId: connectionId,
      DestinationCidrBlock: cidr,
    }),
  );
}

async function removeStaticRoute(client: EC2Client, connectionId: string, cidr: string) {
  await client.send(
    new DeleteVpnConnectionRouteCommand({
      VpnConnectionId: connectionId,
      DestinationCidrBlock: cidr,
    }),
  );
}

/** Edit static routes: the listed prefixes stay or join, the others go. */
export async function saveStaticRoutes(
  client: EC2Client,
  connectionId: string,
  cidrBlocks: readonly string[],
  previousCidrBlocks: readonly string[],
): Promise<void> {
  const { staticRoutes } = await getVpnConnection(client, connectionId);
  const current = staticRoutes.map((route) => route.destinationCidrBlock);
  assertUnchanged(`The static routes of ${connectionId}`, current, previousCidrBlocks);
  const joining = cidrBlocks.filter((block) => !current.includes(block));
  const leaving = current.filter((block) => !cidrBlocks.includes(block));
  await applyAllOrNothing([
    ...joining.map((cidr) => async () => {
      await addStaticRoute(client, connectionId, cidr);
      return () => removeStaticRoute(client, connectionId, cidr);
    }),
    ...leaving.map((cidr) => async () => {
      await removeStaticRoute(client, connectionId, cidr);
      return () => addStaticRoute(client, connectionId, cidr);
    }),
  ]);
}

/** The options to change. EC2 keeps the ones that are left out. */
export interface VpnConnectionOptionsInput extends VpnNetworkCidrs {
  /** Only for a connection to a transit gateway. */
  tunnelBandwidth?: VpnTunnelBandwidth;
}

export async function updateConnectionOptions(
  client: EC2Client,
  connectionId: string,
  { localNetworkCidr, remoteNetworkCidr, tunnelBandwidth }: VpnConnectionOptionsInput,
): Promise<void> {
  const connection = await describeVpnConnection(client, connectionId);
  assertBandwidthFits(tunnelBandwidth, Boolean(connection.TransitGatewayId));
  const isIpv6 = insideIpVersionOf(connection) === 'ipv6';
  await client.send(
    new ModifyVpnConnectionOptionsCommand({
      VpnConnectionId: connectionId,
      ...(isIpv6
        ? { LocalIpv6NetworkCidr: localNetworkCidr, RemoteIpv6NetworkCidr: remoteNetworkCidr }
        : { LocalIpv4NetworkCidr: localNetworkCidr, RemoteIpv4NetworkCidr: remoteNetworkCidr }),
      TunnelBandwidth: tunnelBandwidth,
    }),
  );
}

async function describeConnectionOfTunnel(
  client: EC2Client,
  connectionId: string,
  outsideIpAddress: string,
): Promise<{ connection: VpnConnection; tunnel: TunnelOption }> {
  const connection = await describeVpnConnection(client, connectionId);
  const tunnel = connection.Options?.TunnelOptions?.find(
    ({ OutsideIpAddress }) => OutsideIpAddress === outsideIpAddress,
  );
  if (!tunnel) {
    throw notFoundError('InvalidVpnTunnel.NotFound', 'VPN tunnel', outsideIpAddress);
  }
  return { connection, tunnel };
}

/** EC2 keeps every option that the change leaves out. */
export async function updateTunnel(
  client: EC2Client,
  connectionId: string,
  outsideIpAddress: string,
  change: TunnelChange,
): Promise<void> {
  const { connection, tunnel } = await describeConnectionOfTunnel(
    client,
    connectionId,
    outsideIpAddress,
  );
  if (Object.values(change).every((value) => value === undefined)) return;
  const settings = completeTunnelChange(change, tunnel);
  await withInsideCidrCheck(
    client.send(
      new ModifyVpnTunnelOptionsCommand({
        VpnConnectionId: connectionId,
        VpnTunnelOutsideIpAddress: outsideIpAddress,
        TunnelOptions: toTunnelSpecification(settings, insideIpVersionOf(connection)),
      }),
    ),
  );
}

/** Gives the AWS side of the tunnel a new certificate. EC2 refuses it for pre-shared keys. */
export async function renewTunnelCertificate(
  client: EC2Client,
  connectionId: string,
  outsideIpAddress: string,
): Promise<void> {
  await describeConnectionOfTunnel(client, connectionId, outsideIpAddress);
  await client.send(
    new ModifyVpnTunnelCertificateCommand({
      VpnConnectionId: connectionId,
      VpnTunnelOutsideIpAddress: outsideIpAddress,
    }),
  );
}

export async function deleteVpnConnection(client: EC2Client, connectionId: string): Promise<void> {
  await describeVpnConnection(client, connectionId);
  await client.send(new DeleteVpnConnectionCommand({ VpnConnectionId: connectionId }));
}
