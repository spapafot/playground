import {
  AssociateRouteServerCommand,
  CreateRouteServerCommand,
  DeleteRouteServerCommand,
  DescribeRouteServersCommand,
  DisassociateRouteServerCommand,
  type EC2Client,
  GetRouteServerAssociationsCommand,
  ModifyRouteServerCommand,
  paginateDescribeRouteServers,
  RouteServerPersistRoutesAction,
  type RouteServer,
  type RouteServerAssociation,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { notFoundError, VpcRequestError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import { waitUntil } from '../vpcs/wait.js';
import { listLiveRouteServerEndpoints } from './route-server-endpoints-service.js';

const ASSOCIATED = 'associated';
const DELETED = 'deleted';

export interface RouteServerSummary {
  routeServerId: string;
  name: string | null;
  state: string | null;
  amazonSideAsn: number | null;
  /** The associated VPC, or null. */
  vpcId: string | null;
  /** "associating", "associated" or "disassociating"; null without a VPC. */
  associationState: string | null;
  /** "enabling", "enabled", "resetting", "disabling", "disabled" or "modifying". */
  persistRoutesState: string | null;
  /** Minutes; null while routes are not persisted. */
  persistRoutesDuration: number | null;
  tags: Ec2Tag[];
}

export interface CreateRouteServerInput {
  name?: string;
  amazonSideAsn: number;
  /** Minutes, or null to drop the routes when the BGP sessions end. */
  persistRoutesDuration: number | null;
  tags: Ec2Tag[];
}

function toRouteServerSummary(
  routeServer: RouteServer,
  association: RouteServerAssociation | undefined,
): RouteServerSummary {
  return {
    routeServerId: routeServer.RouteServerId ?? '',
    name: nameFromTags(routeServer.Tags),
    state: routeServer.State ?? null,
    amazonSideAsn: routeServer.AmazonSideAsn ?? null,
    vpcId: association?.VpcId ?? null,
    associationState: association?.State ?? null,
    persistRoutesState: routeServer.PersistRoutesState ?? null,
    persistRoutesDuration: routeServer.PersistRoutesDuration ?? null,
    tags: toTags(routeServer.Tags),
  };
}

/** The one VPC a route server can have. */
async function getAssociation(
  client: EC2Client,
  routeServerId: string,
): Promise<RouteServerAssociation | undefined> {
  const output = await client.send(
    new GetRouteServerAssociationsCommand({ RouteServerId: routeServerId }),
  );
  return output.RouteServerAssociations?.[0];
}

async function withAssociation(
  client: EC2Client,
  routeServer: RouteServer,
): Promise<RouteServerSummary> {
  const association =
    routeServer.State === DELETED
      ? undefined
      : await getAssociation(client, routeServer.RouteServerId ?? '');
  return toRouteServerSummary(routeServer, association);
}

/** Deleted route servers stay listed. */
export async function listRouteServers(client: EC2Client): Promise<RouteServerSummary[]> {
  const routeServers = await collect(
    paginateDescribeRouteServers({ client }, {}),
    (page) => page.RouteServers,
  );
  return Promise.all(routeServers.map((routeServer) => withAssociation(client, routeServer)));
}

export async function getRouteServer(
  client: EC2Client,
  routeServerId: string,
): Promise<RouteServerSummary> {
  const output = await client.send(
    new DescribeRouteServersCommand({ RouteServerIds: [routeServerId] }),
  );
  const routeServer = output.RouteServers?.[0];
  if (!routeServer) {
    throw notFoundError('InvalidRouteServerId.NotFound', 'route server', routeServerId);
  }
  return withAssociation(client, routeServer);
}

/** The VPC of a route server, which its endpoints need. */
export async function requireAssociatedVpc(
  client: EC2Client,
  routeServerId: string,
): Promise<string> {
  const { vpcId } = await getRouteServer(client, routeServerId);
  if (vpcId === null) {
    throw new VpcRequestError(
      'RouteServerNotAssociated',
      'Associate the route server with a VPC first.',
    );
  }
  return vpcId;
}

function persistRoutesInput(duration: number | null) {
  return duration === null
    ? { PersistRoutes: RouteServerPersistRoutesAction.DISABLE }
    : { PersistRoutes: RouteServerPersistRoutesAction.ENABLE, PersistRoutesDuration: duration };
}

export async function createRouteServer(
  client: EC2Client,
  input: CreateRouteServerInput,
): Promise<RouteServerSummary> {
  const { RouteServer: routeServer } = await client.send(
    new CreateRouteServerCommand({
      AmazonSideAsn: input.amazonSideAsn,
      ...persistRoutesInput(input.persistRoutesDuration),
      TagSpecifications: nameTagSpecifications('route-server', input.name, input.tags),
    }),
  );
  if (!routeServer) throw new Error('CreateRouteServer returned no route server.');
  return toRouteServerSummary(routeServer, undefined);
}

export async function updatePersistRoutes(
  client: EC2Client,
  routeServerId: string,
  duration: number | null,
): Promise<void> {
  await client.send(
    new ModifyRouteServerCommand({
      RouteServerId: routeServerId,
      ...persistRoutesInput(duration),
    }),
  );
}

export async function deleteRouteServer(client: EC2Client, routeServerId: string): Promise<void> {
  await client.send(new DeleteRouteServerCommand({ RouteServerId: routeServerId }));
}

/** Waits for the association, so the page that refreshes next can create endpoints. */
export async function associateRouteServer(
  client: EC2Client,
  routeServerId: string,
  vpcId: string,
): Promise<void> {
  // EC2 answers a second association with the same VPC as if it had made one
  const existing = await getAssociation(client, routeServerId);
  if (existing?.VpcId === vpcId && existing.State === ASSOCIATED) {
    throw new VpcRequestError(
      'RouteServerAlreadyAssociated',
      `The route server ${routeServerId} is already associated with ${vpcId}.`,
    );
  }
  await client.send(
    new AssociateRouteServerCommand({ RouteServerId: routeServerId, VpcId: vpcId }),
  );
  await waitUntil(
    async () => (await getAssociation(client, routeServerId))?.State === ASSOCIATED,
    `the association of ${routeServerId}`,
  );
}

/**
 * The emulator lets go of a VPC that still has endpoints of the route server. They would stay
 * in the old VPC while the route server serves another one, so it is refused here.
 */
export async function disassociateRouteServer(
  client: EC2Client,
  routeServerId: string,
): Promise<void> {
  const vpcId = await requireAssociatedVpc(client, routeServerId);
  const endpoints = await listLiveRouteServerEndpoints(client, 'route-server-id', routeServerId);
  if (endpoints.length > 0) {
    throw new VpcRequestError(
      'DependencyViolation',
      `Delete the route server endpoints of ${routeServerId} first.`,
    );
  }
  await client.send(
    new DisassociateRouteServerCommand({ RouteServerId: routeServerId, VpcId: vpcId }),
  );
  await waitUntil(
    async () => (await getAssociation(client, routeServerId)) === undefined,
    `the disassociation of ${routeServerId}`,
  );
}
