import {
  type CarrierGateway,
  DescribeVpnGatewaysCommand,
  type EC2Client,
  type Ec2InstanceConnectEndpoint,
  type EgressOnlyInternetGateway,
  type Filter,
  type FlowLog,
  type Instance,
  type InternetGateway,
  type NatGateway,
  type NetworkInterface,
  paginateDescribeCarrierGateways,
  paginateDescribeEgressOnlyInternetGateways,
  paginateDescribeFlowLogs,
  paginateDescribeInstanceConnectEndpoints,
  paginateDescribeInstances,
  paginateDescribeInternetGateways,
  paginateDescribeNatGateways,
  paginateDescribeNetworkInterfaces,
  paginateDescribeSecurityGroups,
  paginateDescribeSubnets,
  paginateDescribeTransitGatewayVpcAttachments,
  paginateDescribeVpcEndpoints,
  paginateDescribeVpcPeeringConnections,
  type SecurityGroup,
  type Subnet,
  type TransitGatewayVpcAttachment,
  type VpcEndpoint,
  type VpcPeeringConnection,
  type VpnGateway,
} from '@aws-sdk/client-ec2';

/**
 * The resources inside one VPC that the resource map shows and Delete VPC removes or refuses
 * on. Each read filters by the VPC on the emulator instead of listing everything.
 */

const DEFAULT_SECURITY_GROUP_NAME = 'default';
const TERMINATED_STATE = 'terminated';
const DELETED_STATE = 'deleted';
const DETACHED_STATE = 'detached';
const INSTANCE_CONNECT_DELETED_STATE = 'delete-complete';
// These stay listed for a while and can neither carry traffic nor be deleted
const CLOSED_PEERING_CODES = new Set(['deleted', 'deleting', 'expired', 'failed', 'rejected']);
const CLOSED_TRANSIT_ATTACHMENT_STATES = new Set(['deleted', 'failed', 'rejected']);
// Interfaces that belong to a NAT gateway or an endpoint go with that resource. The SDK spells
// the NAT type "natGateway"; EC2 answers "nat_gateway"
const MANAGED_INTERFACE_TYPES = new Set([
  'natGateway',
  'nat_gateway',
  'vpc_endpoint',
  'gateway_load_balancer_endpoint',
]);

function vpcFilter(vpcId: string, name = 'vpc-id'): Filter[] {
  return [{ Name: name, Values: [vpcId] }];
}

async function collect<Page, Item>(
  pages: AsyncIterable<Page>,
  itemsOf: (page: Page) => Item[] | undefined,
): Promise<Item[]> {
  const items: Item[] = [];
  for await (const page of pages) items.push(...(itemsOf(page) ?? []));
  return items;
}

export function listVpcSubnets(client: EC2Client, vpcId: string): Promise<Subnet[]> {
  return collect(
    paginateDescribeSubnets({ client }, { Filters: vpcFilter(vpcId) }),
    (page) => page.Subnets,
  );
}

export function listAttachedInternetGateways(
  client: EC2Client,
  vpcId: string,
): Promise<InternetGateway[]> {
  return collect(
    paginateDescribeInternetGateways(
      { client },
      { Filters: vpcFilter(vpcId, 'attachment.vpc-id') },
    ),
    (page) => page.InternetGateways,
  );
}

/** NAT gateways that are not deleted yet; deleted ones stay listed with a DeleteTime. */
export async function listLiveNatGateways(client: EC2Client, vpcId: string): Promise<NatGateway[]> {
  // DescribeNatGateways names its filter parameter "Filter", not "Filters"
  const gateways = await collect(
    paginateDescribeNatGateways({ client }, { Filter: vpcFilter(vpcId) }),
    (page) => page.NatGateways,
  );
  return gateways.filter((gateway) => gateway.State !== DELETED_STATE);
}

export async function listLiveVpcEndpoints(
  client: EC2Client,
  vpcId: string,
): Promise<VpcEndpoint[]> {
  const endpoints = await collect(
    paginateDescribeVpcEndpoints({ client }, { Filters: vpcFilter(vpcId) }),
    (page) => page.VpcEndpoints,
  );
  return endpoints.filter((endpoint) => endpoint.State?.toLowerCase() !== DELETED_STATE);
}

/** Security groups other than the VPC's "default" group, which goes with the VPC. */
export async function listNonDefaultSecurityGroups(
  client: EC2Client,
  vpcId: string,
): Promise<SecurityGroup[]> {
  const groups = await collect(
    paginateDescribeSecurityGroups({ client }, { Filters: vpcFilter(vpcId) }),
    (page) => page.SecurityGroups,
  );
  return groups.filter((group) => group.GroupName !== DEFAULT_SECURITY_GROUP_NAME);
}

/** Instances in the VPC that are not terminated; they block Delete VPC. */
export async function listActiveInstances(client: EC2Client, vpcId: string): Promise<Instance[]> {
  const reservations = await collect(
    paginateDescribeInstances({ client }, { Filters: vpcFilter(vpcId) }),
    (page) => page.Reservations,
  );
  return reservations
    .flatMap((reservation) => reservation.Instances ?? [])
    .filter((instance) => instance.State?.Name !== TERMINATED_STATE);
}

/**
 * Every network interface of the VPC, those of instances, NAT gateways and endpoints included.
 */
export function listVpcNetworkInterfaces(
  client: EC2Client,
  vpcId: string,
): Promise<NetworkInterface[]> {
  return collect(
    paginateDescribeNetworkInterfaces({ client }, { Filters: vpcFilter(vpcId) }),
    (page) => page.NetworkInterfaces,
  );
}

/**
 * Network interfaces Delete VPC cannot remove: those not attached to an instance (instances are
 * counted on their own) and not owned by a NAT gateway or an interface endpoint.
 */
export async function listOtherNetworkInterfaces(
  client: EC2Client,
  vpcId: string,
): Promise<NetworkInterface[]> {
  const interfaces = await listVpcNetworkInterfaces(client, vpcId);
  return interfaces.filter(
    (networkInterface) =>
      !networkInterface.Attachment?.InstanceId &&
      !MANAGED_INTERFACE_TYPES.has(networkInterface.InterfaceType ?? ''),
  );
}

/** Virtual private gateways attached to the VPC. DescribeVpnGateways has no pages. */
export async function listAttachedVpnGateways(
  client: EC2Client,
  vpcId: string,
): Promise<VpnGateway[]> {
  const output = await client.send(
    new DescribeVpnGatewaysCommand({ Filters: vpcFilter(vpcId, 'attachment.vpc-id') }),
  );
  return (output.VpnGateways ?? []).filter(
    (gateway) =>
      gateway.State !== DELETED_STATE &&
      (gateway.VpcAttachments ?? []).some(
        (attachment) => attachment.VpcId === vpcId && attachment.State !== DETACHED_STATE,
      ),
  );
}

/** Egress-only internet gateways of the VPC; their describe call has no VPC filter. */
export async function listEgressOnlyInternetGateways(
  client: EC2Client,
  vpcId: string,
): Promise<EgressOnlyInternetGateway[]> {
  const gateways = await collect(
    paginateDescribeEgressOnlyInternetGateways({ client }, {}),
    (page) => page.EgressOnlyInternetGateways,
  );
  return gateways.filter((gateway) =>
    (gateway.Attachments ?? []).some((attachment) => attachment.VpcId === vpcId),
  );
}

/** Peering connections that are active or wait for an answer, on either side of the VPC. */
export async function listOpenPeeringConnections(
  client: EC2Client,
  vpcId: string,
): Promise<VpcPeeringConnection[]> {
  const sides = await Promise.all(
    ['requester-vpc-info.vpc-id', 'accepter-vpc-info.vpc-id'].map((filterName) =>
      collect(
        paginateDescribeVpcPeeringConnections(
          { client },
          { Filters: vpcFilter(vpcId, filterName) },
        ),
        (page) => page.VpcPeeringConnections,
      ),
    ),
  );
  const byId = new Map(
    sides.flat().map((connection) => [connection.VpcPeeringConnectionId, connection]),
  );
  return [...byId.values()].filter(
    (connection) => !CLOSED_PEERING_CODES.has(connection.Status?.Code ?? ''),
  );
}

export async function listTransitGatewayAttachments(
  client: EC2Client,
  vpcId: string,
): Promise<TransitGatewayVpcAttachment[]> {
  const attachments = await collect(
    paginateDescribeTransitGatewayVpcAttachments({ client }, { Filters: vpcFilter(vpcId) }),
    (page) => page.TransitGatewayVpcAttachments,
  );
  return attachments.filter(
    (attachment) => !CLOSED_TRANSIT_ATTACHMENT_STATES.has(attachment.State ?? ''),
  );
}

export async function listCarrierGateways(
  client: EC2Client,
  vpcId: string,
): Promise<CarrierGateway[]> {
  const gateways = await collect(
    paginateDescribeCarrierGateways({ client }, { Filters: vpcFilter(vpcId) }),
    (page) => page.CarrierGateways,
  );
  return gateways.filter((gateway) => gateway.State !== DELETED_STATE);
}

export async function listInstanceConnectEndpoints(
  client: EC2Client,
  vpcId: string,
): Promise<Ec2InstanceConnectEndpoint[]> {
  const endpoints = await collect(
    paginateDescribeInstanceConnectEndpoints({ client }, { Filters: vpcFilter(vpcId) }),
    (page) => page.InstanceConnectEndpoints,
  );
  return endpoints.filter((endpoint) => endpoint.State !== INSTANCE_CONNECT_DELETED_STATE);
}

/** The flow logs of the VPC, its subnets and its network interfaces. */
export async function listVpcFlowLogs(client: EC2Client, vpcId: string): Promise<FlowLog[]> {
  const [flowLogs, subnets, networkInterfaces] = await Promise.all([
    collect(paginateDescribeFlowLogs({ client }, {}), (page) => page.FlowLogs),
    listVpcSubnets(client, vpcId),
    listVpcNetworkInterfaces(client, vpcId),
  ]);
  const resourceIds = new Set<string | undefined>([
    vpcId,
    ...subnets.map((subnet) => subnet.SubnetId),
    ...networkInterfaces.map((networkInterface) => networkInterface.NetworkInterfaceId),
  ]);
  return flowLogs.filter((flowLog) => resourceIds.has(flowLog.ResourceId));
}
