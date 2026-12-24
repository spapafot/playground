import {
  AcceptVpcPeeringConnectionCommand,
  CreateRouteCommand,
  CreateVpcPeeringConnectionCommand,
  DeleteRouteCommand,
  DeleteVpcPeeringConnectionCommand,
  DescribeVpcPeeringConnectionsCommand,
  DescribeVpcsCommand,
  type EC2Client,
  ModifyVpcPeeringConnectionOptionsCommand,
  paginateDescribeRouteTables,
  paginateDescribeVpcPeeringConnections,
  RejectVpcPeeringConnectionCommand,
  type Route,
  type RouteTable,
  type VpcPeeringConnection,
  type VpcPeeringConnectionVpcInfo,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toIsoTime, toTags } from '../../ec2/ec2-mappers.js';
import { applyAllOrNothing, type Change } from '../all-or-nothing.js';
import { isActiveCidrState } from '../vpc-cidrs.js';
import { invalidInputError, notFoundError, VpcRequestError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import { cidrsOverlap } from '../vpc-workflows/workflow-cidr.js';
import { waitUntil } from '../vpcs/wait.js';

/** The state while the emulator checks a new request, and the one before it is active. */
const INITIATING_CODE = 'initiating-request';
const PROVISIONING_CODE = 'provisioning';
const FAILED_CODE = 'failed';
const ACTIVE_CODE = 'active';

export interface PeeredVpc {
  vpcId: string | null;
  ownerId: string | null;
  region: string | null;
  cidrBlocks: string[];
  ipv6CidrBlocks: string[];
  /** Whether its public DNS hostnames resolve to private addresses from the other VPC. */
  allowsRemoteDnsResolution: boolean;
}

export interface PeeringConnectionSummary {
  peeringConnectionId: string;
  name: string | null;
  status: string | null;
  statusMessage: string | null;
  requester: PeeredVpc;
  accepter: PeeredVpc;
  /** When a request nobody answers expires. */
  expiresAt: string | null;
  tags: Ec2Tag[];
}

export interface CreatePeeringConnectionInput {
  name?: string;
  requesterVpcId: string;
  accepterVpcId: string;
  tags: Ec2Tag[];
}

export interface PeeringDnsSettings {
  requester: boolean;
  accepter: boolean;
}

/** A route table that sends traffic through the peering connection. */
export interface PeeringRouteTable {
  routeTableId: string;
  name: string | null;
  vpcId: string | null;
  destinations: string[];
}

function toPeeredVpc(info: VpcPeeringConnectionVpcInfo | undefined): PeeredVpc {
  const blocks = (info?.CidrBlockSet ?? []).map((block) => block.CidrBlock);
  return {
    vpcId: info?.VpcId ?? null,
    ownerId: info?.OwnerId ?? null,
    region: info?.Region ?? null,
    cidrBlocks: (blocks.length > 0 ? blocks : [info?.CidrBlock]).filter(
      (block) => block !== undefined,
    ),
    ipv6CidrBlocks: (info?.Ipv6CidrBlockSet ?? [])
      .map((block) => block.Ipv6CidrBlock)
      .filter((block) => block !== undefined),
    allowsRemoteDnsResolution: info?.PeeringOptions?.AllowDnsResolutionFromRemoteVpc ?? false,
  };
}

export function toPeeringConnectionSummary(
  connection: VpcPeeringConnection,
): PeeringConnectionSummary {
  return {
    peeringConnectionId: connection.VpcPeeringConnectionId ?? '',
    name: nameFromTags(connection.Tags),
    status: connection.Status?.Code ?? null,
    statusMessage: connection.Status?.Message ?? null,
    requester: toPeeredVpc(connection.RequesterVpcInfo),
    accepter: toPeeredVpc(connection.AccepterVpcInfo),
    expiresAt: toIsoTime(connection.ExpirationTime),
    tags: toTags(connection.Tags),
  };
}

export async function listPeeringConnections(
  client: EC2Client,
): Promise<PeeringConnectionSummary[]> {
  const connections = await collect(
    paginateDescribeVpcPeeringConnections({ client }, {}),
    (page) => page.VpcPeeringConnections,
  );
  return connections.map(toPeeringConnectionSummary);
}

export async function getPeeringConnection(
  client: EC2Client,
  peeringConnectionId: string,
): Promise<PeeringConnectionSummary> {
  const output = await client.send(
    new DescribeVpcPeeringConnectionsCommand({ VpcPeeringConnectionIds: [peeringConnectionId] }),
  );
  const connection = output.VpcPeeringConnections?.[0];
  if (!connection) {
    throw notFoundError(
      'InvalidVpcPeeringConnectionID.NotFound',
      'peering connection',
      peeringConnectionId,
    );
  }
  return toPeeringConnectionSummary(connection);
}

/**
 * Checks what would end as a "failed" connection, which nobody can delete: the same VPC twice,
 * or blocks that overlap.
 */
async function assertCanPeer(
  client: EC2Client,
  requesterVpcId: string,
  accepterVpcId: string,
): Promise<void> {
  if (requesterVpcId === accepterVpcId) throw invalidInputError('Choose two different VPCs.');
  const { Vpcs = [] } = await client.send(
    new DescribeVpcsCommand({ VpcIds: [requesterVpcId, accepterVpcId] }),
  );
  const blocksOf = (vpcId: string) =>
    (Vpcs.find((vpc) => vpc.VpcId === vpcId)?.CidrBlockAssociationSet ?? [])
      .filter((association) => isActiveCidrState(association.CidrBlockState?.State))
      .map((association) => association.CidrBlock ?? '');
  for (const requesterBlock of blocksOf(requesterVpcId)) {
    const overlap = blocksOf(accepterVpcId).find((block) => cidrsOverlap(requesterBlock, block));
    if (overlap) {
      throw invalidInputError(
        `The CIDR blocks of the VPCs overlap: ${requesterBlock} and ${overlap}. Choose VPCs without a common address range.`,
      );
    }
  }
}

/** Waits until the emulator has moved the connection past the state, then returns it. */
async function waitPast(
  client: EC2Client,
  peeringConnectionId: string,
  status: string,
): Promise<PeeringConnectionSummary> {
  let connection = await getPeeringConnection(client, peeringConnectionId);
  await waitUntil(async () => {
    if (connection.status !== status) return true;
    connection = await getPeeringConnection(client, peeringConnectionId);
    return connection.status !== status;
  }, `the peering connection ${peeringConnectionId}`);
  return connection;
}

export async function createPeeringConnection(
  client: EC2Client,
  input: CreatePeeringConnectionInput,
): Promise<PeeringConnectionSummary> {
  await assertCanPeer(client, input.requesterVpcId, input.accepterVpcId);
  const output = await client.send(
    new CreateVpcPeeringConnectionCommand({
      VpcId: input.requesterVpcId,
      PeerVpcId: input.accepterVpcId,
      TagSpecifications: nameTagSpecifications('vpc-peering-connection', input.name, input.tags),
    }),
  );
  const peeringConnectionId = output.VpcPeeringConnection?.VpcPeeringConnectionId;
  if (!peeringConnectionId) {
    throw new Error('CreateVpcPeeringConnection returned no connection.');
  }
  const connection = await waitPast(client, peeringConnectionId, INITIATING_CODE);
  if (connection.status === FAILED_CODE) {
    throw invalidInputError(connection.statusMessage ?? 'The peering connection failed.');
  }
  return connection;
}

export async function acceptPeeringConnection(
  client: EC2Client,
  peeringConnectionId: string,
): Promise<void> {
  await client.send(
    new AcceptVpcPeeringConnectionCommand({ VpcPeeringConnectionId: peeringConnectionId }),
  );
  await waitPast(client, peeringConnectionId, PROVISIONING_CODE);
}

export async function rejectPeeringConnection(
  client: EC2Client,
  peeringConnectionId: string,
): Promise<void> {
  await client.send(
    new RejectVpcPeeringConnectionCommand({ VpcPeeringConnectionId: peeringConnectionId }),
  );
}

/** EC2 keeps the options of a side that the request leaves out. */
export async function updatePeeringDnsSettings(
  client: EC2Client,
  peeringConnectionId: string,
  settings: Partial<PeeringDnsSettings>,
): Promise<void> {
  const { status } = await getPeeringConnection(client, peeringConnectionId);
  if (status !== ACTIVE_CODE) {
    throw new VpcRequestError(
      'OperationNotPermitted',
      `The DNS settings of peering connection ${peeringConnectionId} can only change while it is active. Its status is "${status}".`,
    );
  }
  const toOptions = (isAllowed: boolean | undefined) =>
    isAllowed === undefined ? undefined : { AllowDnsResolutionFromRemoteVpc: isAllowed };
  await client.send(
    new ModifyVpcPeeringConnectionOptionsCommand({
      VpcPeeringConnectionId: peeringConnectionId,
      RequesterPeeringConnectionOptions: toOptions(settings.requester),
      AccepterPeeringConnectionOptions: toOptions(settings.accepter),
    }),
  );
}

function routesThrough(table: RouteTable, peeringConnectionId: string): Route[] {
  return (table.Routes ?? []).filter(
    (route) => route.VpcPeeringConnectionId === peeringConnectionId,
  );
}

function destinationOf(route: Route): string {
  return (
    route.DestinationCidrBlock ??
    route.DestinationIpv6CidrBlock ??
    route.DestinationPrefixListId ??
    ''
  );
}

async function describeTablesThrough(
  client: EC2Client,
  peeringConnectionId: string,
): Promise<RouteTable[]> {
  const tables = await collect(
    paginateDescribeRouteTables({ client }, {}),
    (page) => page.RouteTables,
  );
  return tables.filter((table) => routesThrough(table, peeringConnectionId).length > 0);
}

export async function listPeeringRouteTables(
  client: EC2Client,
  peeringConnectionId: string,
): Promise<PeeringRouteTable[]> {
  await getPeeringConnection(client, peeringConnectionId);
  const tables = await describeTablesThrough(client, peeringConnectionId);
  return tables.map((table) => ({
    routeTableId: table.RouteTableId ?? '',
    name: nameFromTags(table.Tags),
    vpcId: table.VpcId ?? null,
    destinations: routesThrough(table, peeringConnectionId).map(destinationOf),
  }));
}

/** Deletes one route through a connection; the connection still exists, so it can be put back. */
function deleteRouteThrough(
  client: EC2Client,
  peeringConnectionId: string,
  table: RouteTable,
  route: Route,
): Change {
  const key = {
    RouteTableId: table.RouteTableId,
    DestinationCidrBlock: route.DestinationCidrBlock,
    DestinationIpv6CidrBlock: route.DestinationIpv6CidrBlock,
    DestinationPrefixListId: route.DestinationPrefixListId,
  };
  return async () => {
    await client.send(new DeleteRouteCommand(key));
    return () =>
      client.send(new CreateRouteCommand({ ...key, VpcPeeringConnectionId: peeringConnectionId }));
  };
}

/**
 * Deletes the connection, and the routes through it when asked; they would stay blackholes. The
 * routes go first and come back when the connection cannot be deleted.
 */
export async function deletePeeringConnection(
  client: EC2Client,
  peeringConnectionId: string,
  { deletesRoutes }: { deletesRoutes: boolean },
): Promise<void> {
  await getPeeringConnection(client, peeringConnectionId);
  const tables = deletesRoutes ? await describeTablesThrough(client, peeringConnectionId) : [];
  const routeChanges = tables.flatMap((table) =>
    routesThrough(table, peeringConnectionId).map((route) =>
      deleteRouteThrough(client, peeringConnectionId, table, route),
    ),
  );
  await applyAllOrNothing([
    ...routeChanges,
    async () => {
      await client.send(
        new DeleteVpcPeeringConnectionCommand({ VpcPeeringConnectionId: peeringConnectionId }),
      );
      return async () => undefined;
    },
  ]);
}
