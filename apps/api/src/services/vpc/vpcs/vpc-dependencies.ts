import {
  type EC2Client,
  type Filter,
  type Instance,
  type InternetGateway,
  type NatGateway,
  type NetworkInterface,
  paginateDescribeInstances,
  paginateDescribeInternetGateways,
  paginateDescribeNatGateways,
  paginateDescribeNetworkInterfaces,
  paginateDescribeSecurityGroups,
  paginateDescribeSubnets,
  paginateDescribeVpcEndpoints,
  type SecurityGroup,
  type Subnet,
  type VpcEndpoint,
} from '@aws-sdk/client-ec2';

/**
 * The resources inside one VPC that the resource map shows and Delete VPC removes or refuses
 * on. Each read filters by the VPC on the emulator instead of listing everything.
 */

const DEFAULT_SECURITY_GROUP_NAME = 'default';
const TERMINATED_STATE = 'terminated';
const DELETED_STATE = 'deleted';
// Interfaces that belong to a NAT gateway or an interface endpoint go with that resource. The
// SDK spells the NAT type "natGateway"; EC2 answers "nat_gateway"
const MANAGED_INTERFACE_TYPES = new Set(['natGateway', 'nat_gateway', 'vpc_endpoint']);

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
 * Network interfaces Delete VPC cannot remove: those not attached to an instance (instances are
 * counted on their own) and not owned by a NAT gateway or an interface endpoint.
 */
export async function listOtherNetworkInterfaces(
  client: EC2Client,
  vpcId: string,
): Promise<NetworkInterface[]> {
  const interfaces = await collect(
    paginateDescribeNetworkInterfaces({ client }, { Filters: vpcFilter(vpcId) }),
    (page) => page.NetworkInterfaces,
  );
  return interfaces.filter(
    (networkInterface) =>
      !networkInterface.Attachment?.InstanceId &&
      !MANAGED_INTERFACE_TYPES.has(networkInterface.InterfaceType ?? ''),
  );
}
