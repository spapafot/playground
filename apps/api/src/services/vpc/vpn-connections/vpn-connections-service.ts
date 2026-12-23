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
import { notFoundError, VpcRequestError } from '../vpc-errors.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import {
  type InsideIpVersion,
  toTunnelSpecification,
  toVpnTunnel,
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

export interface VpnConnectionDetail extends VpnConnectionSummary {
  category: string | null;
  insideIpVersion: InsideIpVersion;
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

/** Best effort: the error of the step that failed matters more than one of the clean-up. */
async function cleanUpQuietly(cleanUp: () => Promise<unknown>): Promise<void> {
  try {
    await cleanUp();
  } catch {
    // The original error is thrown by the caller
  }
}

async function startConnection(
  client: EC2Client,
  input: CreateVpnConnectionInput,
  customerGatewayId: string,
): Promise<string> {
  const isIpv6 = input.insideIpVersion === 'ipv6';
  const output = await client.send(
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
  if ('id' in customerGateway) {
    await assertNoConnectionBetween(client, target, customerGateway.id);
    const connectionId = await startConnection(client, input, customerGateway.id);
    return getVpnConnection(client, connectionId);
  }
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

export async function updateNetworkCidrs(
  client: EC2Client,
  connectionId: string,
  { localNetworkCidr, remoteNetworkCidr }: Required<VpnNetworkCidrs>,
): Promise<void> {
  const isIpv6 = insideIpVersionOf(await describeVpnConnection(client, connectionId)) === 'ipv6';
  await client.send(
    new ModifyVpnConnectionOptionsCommand({
      VpnConnectionId: connectionId,
      ...(isIpv6
        ? { LocalIpv6NetworkCidr: localNetworkCidr, RemoteIpv6NetworkCidr: remoteNetworkCidr }
        : { LocalIpv4NetworkCidr: localNetworkCidr, RemoteIpv4NetworkCidr: remoteNetworkCidr }),
    }),
  );
}

async function describeConnectionOfTunnel(
  client: EC2Client,
  connectionId: string,
  outsideIpAddress: string,
): Promise<VpnConnection> {
  const connection = await describeVpnConnection(client, connectionId);
  const hasTunnel = connection.Options?.TunnelOptions?.some(
    (tunnel) => tunnel.OutsideIpAddress === outsideIpAddress,
  );
  if (!hasTunnel) {
    throw notFoundError('InvalidVpnTunnel.NotFound', 'VPN tunnel', outsideIpAddress);
  }
  return connection;
}

/** EC2 keeps every option that `settings` leaves out. */
export async function updateTunnel(
  client: EC2Client,
  connectionId: string,
  outsideIpAddress: string,
  settings: TunnelSettings,
): Promise<void> {
  const connection = await describeConnectionOfTunnel(client, connectionId, outsideIpAddress);
  if (Object.values(settings).every((value) => value === undefined)) return;
  await client.send(
    new ModifyVpnTunnelOptionsCommand({
      VpnConnectionId: connectionId,
      VpnTunnelOutsideIpAddress: outsideIpAddress,
      TunnelOptions: toTunnelSpecification(settings, insideIpVersionOf(connection)),
    }),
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
