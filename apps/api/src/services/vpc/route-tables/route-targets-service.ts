import type { EC2Client, Tag } from '@aws-sdk/client-ec2';
import { nameFromTags } from '../../ec2/ec2-mappers.js';
import {
  listActiveInstances,
  listAttachedInternetGateways,
  listAttachedVpnGateways,
  listEgressOnlyInternetGateways,
  listLiveNatGateways,
  listLiveVpcEndpoints,
  listOpenPeeringConnections,
  listTransitGatewayAttachments,
  listVpcNetworkInterfaces,
} from '../vpcs/vpc-dependencies.js';
import { describeRouteTable, type EditableTargetType } from './route-tables-service.js';

/** Resources in these states are on their way out, so Edit routes does not offer them. */
const LEAVING_STATES = new Set(['deleting', 'failed', 'shutting-down', 'detaching']);
const ATTACHED = 'attached';
const LOAD_BALANCER_ENDPOINT = 'GatewayLoadBalancer';

/** One choice of the target select of Edit routes. */
export interface RouteTargetOption {
  id: string;
  name: string | null;
  /** The resource's state or status, for the option's description. */
  state: string | null;
}

export type RouteTargets = Record<EditableTargetType, RouteTargetOption[]>;

function toOption(
  id: string | undefined,
  tags: readonly Tag[] | undefined,
  state: string | undefined,
): RouteTargetOption {
  return { id: id ?? '', name: nameFromTags(tags), state: state ?? null };
}

/** The resources of the route table's VPC that a route can target, by target type. */
export async function listRouteTargets(
  client: EC2Client,
  routeTableId: string,
): Promise<RouteTargets> {
  const table = await describeRouteTable(client, routeTableId);
  const vpcId = table.VpcId ?? '';
  const [
    egressOnlyGateways,
    endpoints,
    instances,
    internetGateways,
    natGateways,
    networkInterfaces,
    peeringConnections,
    transitGatewayAttachments,
    vpnGateways,
  ] = await Promise.all([
    listEgressOnlyInternetGateways(client, vpcId),
    listLiveVpcEndpoints(client, vpcId),
    listActiveInstances(client, vpcId),
    listAttachedInternetGateways(client, vpcId),
    listLiveNatGateways(client, vpcId),
    listVpcNetworkInterfaces(client, vpcId),
    listOpenPeeringConnections(client, vpcId),
    listTransitGatewayAttachments(client, vpcId),
    listAttachedVpnGateways(client, vpcId),
  ]);
  const usable = (options: RouteTargetOption[]) =>
    options.filter((option) => !LEAVING_STATES.has(option.state?.toLowerCase() ?? ''));
  return {
    'egress-only-internet-gateway': egressOnlyGateways.map((gateway) =>
      toOption(gateway.EgressOnlyInternetGatewayId, gateway.Tags, ATTACHED),
    ),
    'gateway-load-balancer-endpoint': usable(
      endpoints
        .filter((endpoint) => endpoint.VpcEndpointType === LOAD_BALANCER_ENDPOINT)
        .map((endpoint) => toOption(endpoint.VpcEndpointId, endpoint.Tags, endpoint.State)),
    ),
    instance: usable(
      instances.map((instance) =>
        toOption(instance.InstanceId, instance.Tags, instance.State?.Name),
      ),
    ),
    'internet-gateway': internetGateways.map((gateway) =>
      toOption(gateway.InternetGatewayId, gateway.Tags, ATTACHED),
    ),
    'nat-gateway': usable(
      natGateways.map((gateway) => toOption(gateway.NatGatewayId, gateway.Tags, gateway.State)),
    ),
    'network-interface': networkInterfaces.map(
      ({ NetworkInterfaceId, TagSet, Description, Status }) => ({
        id: NetworkInterfaceId ?? '',
        name: nameFromTags(TagSet) ?? (Description || null),
        state: Status ?? null,
      }),
    ),
    'peering-connection': peeringConnections.map((connection) =>
      toOption(connection.VpcPeeringConnectionId, connection.Tags, connection.Status?.Code),
    ),
    // The attachment has a name of its own, so the gateway shows without one
    'transit-gateway': usable(
      transitGatewayAttachments.map((attachment) =>
        toOption(attachment.TransitGatewayId, undefined, attachment.State),
      ),
    ),
    'virtual-private-gateway': vpnGateways.map((gateway) =>
      toOption(gateway.VpnGatewayId, gateway.Tags, ATTACHED),
    ),
  };
}
