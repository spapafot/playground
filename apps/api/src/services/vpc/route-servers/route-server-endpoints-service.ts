import {
  CreateRouteServerEndpointCommand,
  DeleteRouteServerEndpointCommand,
  type EC2Client,
  paginateDescribeRouteServerEndpoints,
  type RouteServerEndpoint,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { toBlockers, withDetail } from '../deletion-blockers.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import { waitUntil } from '../vpcs/wait.js';

const GONE_STATES: ReadonlySet<string | undefined> = new Set(['deleting', 'deleted']);

type EndpointFilterName = 'route-server-id' | 'subnet-id' | 'vpc-id';

export interface RouteServerEndpointSummary {
  endpointId: string;
  name: string | null;
  state: string | null;
  failureReason: string | null;
  subnetId: string | null;
  networkInterfaceId: string | null;
  networkInterfaceAddress: string | null;
  tags: Ec2Tag[];
}

export interface CreateRouteServerEndpointInput {
  name?: string;
  subnetId: string;
  tags: Ec2Tag[];
}

function toEndpointSummary(endpoint: RouteServerEndpoint): RouteServerEndpointSummary {
  return {
    endpointId: endpoint.RouteServerEndpointId ?? '',
    name: nameFromTags(endpoint.Tags),
    state: endpoint.State ?? null,
    failureReason: endpoint.FailureReason ?? null,
    subnetId: endpoint.SubnetId ?? null,
    networkInterfaceId: endpoint.EniId ?? null,
    networkInterfaceAddress: endpoint.EniAddress ?? null,
    tags: toTags(endpoint.Tags),
  };
}

function describeEndpoints(
  client: EC2Client,
  filterName: EndpointFilterName,
  id: string,
): Promise<RouteServerEndpoint[]> {
  return collect(
    paginateDescribeRouteServerEndpoints(
      { client },
      { Filters: [{ Name: filterName, Values: [id] }] },
    ),
    (page) => page.RouteServerEndpoints,
  );
}

/** Deleted endpoints stay listed. */
export async function listRouteServerEndpoints(
  client: EC2Client,
  routeServerId: string,
): Promise<RouteServerEndpointSummary[]> {
  return (await describeEndpoints(client, 'route-server-id', routeServerId)).map(toEndpointSummary);
}

export async function listLiveRouteServerEndpoints(
  client: EC2Client,
  filterName: EndpointFilterName,
  id: string,
): Promise<RouteServerEndpointSummary[]> {
  const endpoints = await describeEndpoints(client, filterName, id);
  return endpoints.filter(({ State }) => !GONE_STATES.has(State)).map(toEndpointSummary);
}

/**
 * AWS keeps a subnet and a VPC while the network interface of an endpoint is in it. The
 * emulator deletes them and leaves the endpoint behind.
 */
export async function listRouteServerEndpointBlockers(
  client: EC2Client,
  place: 'subnet' | 'VPC',
  id: string,
): Promise<string[]> {
  const filterName = place === 'subnet' ? 'subnet-id' : 'vpc-id';
  const endpoints = await listLiveRouteServerEndpoints(client, filterName, id);
  return toBlockers(
    `Delete the route server endpoints in this ${place} first`,
    endpoints.map(({ endpointId, name }) => withDetail(endpointId, name)),
  );
}

export async function createRouteServerEndpoint(
  client: EC2Client,
  routeServerId: string,
  input: CreateRouteServerEndpointInput,
): Promise<RouteServerEndpointSummary> {
  const { RouteServerEndpoint: endpoint } = await client.send(
    new CreateRouteServerEndpointCommand({
      RouteServerId: routeServerId,
      SubnetId: input.subnetId,
      TagSpecifications: nameTagSpecifications('route-server-endpoint', input.name, input.tags),
    }),
  );
  if (!endpoint) throw new Error('CreateRouteServerEndpoint returned no endpoint.');
  return toEndpointSummary(endpoint);
}

/** Waits until the endpoint is gone, because it blocks the disassociation until then. */
export async function deleteRouteServerEndpoint(
  client: EC2Client,
  routeServerId: string,
  endpointId: string,
): Promise<void> {
  await client.send(new DeleteRouteServerEndpointCommand({ RouteServerEndpointId: endpointId }));
  await waitUntil(
    async () =>
      (await listRouteServerEndpoints(client, routeServerId)).every(
        (endpoint) => endpoint.endpointId !== endpointId || endpoint.state === 'deleted',
      ),
    `the deletion of ${endpointId}`,
  );
}
