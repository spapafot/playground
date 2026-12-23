import {
  DescribeAddressesCommand,
  DescribeCustomerGatewaysCommand,
  DescribeVpnConnectionsCommand,
  DescribeVpnGatewaysCommand,
  type EC2Client,
  paginateDescribeDhcpOptions,
  paginateDescribeEgressOnlyInternetGateways,
  paginateDescribeInstanceConnectEndpoints,
  paginateDescribeInstances,
  paginateDescribeInternetGateways,
  paginateDescribeNatGateways,
  paginateDescribeNetworkAcls,
  paginateDescribeRouteTables,
  paginateDescribeSecurityGroups,
  paginateDescribeSubnets,
  paginateDescribeVpcEndpoints,
  paginateDescribeVpcEndpointServiceConfigurations,
  paginateDescribeVpcPeeringConnections,
  paginateDescribeVpcs,
} from '@aws-sdk/client-ec2';

/** Instance Connect endpoints have states of their own. */
const DELETED_STATES: ReadonlySet<string | undefined> = new Set(['deleted', 'delete-complete']);

async function countPages<Page>(
  pages: AsyncIterable<Page>,
  countPage: (page: Page) => number | undefined,
): Promise<number> {
  let total = 0;
  for await (const page of pages) total += countPage(page) ?? 0;
  return total;
}

/** Some deleted resources stay listed for a while; the dashboard does not count them. */
function countLive(resources: ReadonlyArray<{ State?: string }> | undefined): number {
  return (resources ?? []).filter((resource) => !DELETED_STATES.has(resource.State)).length;
}

export async function countVpcs(client: EC2Client): Promise<number> {
  return countPages(paginateDescribeVpcs({ client }, {}), (page) => page.Vpcs?.length);
}

/** The "Resources by Region" counters Playground has a page for, in the console's order. */
const COUNTERS = {
  vpcs: countVpcs,
  subnets: (client: EC2Client) =>
    countPages(paginateDescribeSubnets({ client }, {}), (page) => page.Subnets?.length),
  routeTables: (client: EC2Client) =>
    countPages(paginateDescribeRouteTables({ client }, {}), (page) => page.RouteTables?.length),
  internetGateways: (client: EC2Client) =>
    countPages(
      paginateDescribeInternetGateways({ client }, {}),
      (page) => page.InternetGateways?.length,
    ),
  egressOnlyInternetGateways: (client: EC2Client) =>
    countPages(
      paginateDescribeEgressOnlyInternetGateways({ client }, {}),
      (page) => page.EgressOnlyInternetGateways?.length,
    ),
  dhcpOptionSets: (client: EC2Client) =>
    countPages(paginateDescribeDhcpOptions({ client }, {}), (page) => page.DhcpOptions?.length),
  // DescribeAddresses is not paginated: it returns every address at once
  elasticIps: async (client: EC2Client) =>
    (await client.send(new DescribeAddressesCommand({}))).Addresses?.length ?? 0,
  natGateways: (client: EC2Client) =>
    countPages(paginateDescribeNatGateways({ client }, {}), (page) => countLive(page.NatGateways)),
  endpoints: (client: EC2Client) =>
    countPages(paginateDescribeVpcEndpoints({ client }, {}), (page) => page.VpcEndpoints?.length),
  instanceConnectEndpoints: (client: EC2Client) =>
    countPages(paginateDescribeInstanceConnectEndpoints({ client }, {}), (page) =>
      countLive(page.InstanceConnectEndpoints),
    ),
  endpointServices: (client: EC2Client) =>
    countPages(
      paginateDescribeVpcEndpointServiceConfigurations({ client }, {}),
      (page) => page.ServiceConfigurations?.length,
    ),
  peeringConnections: (client: EC2Client) =>
    countPages(
      paginateDescribeVpcPeeringConnections({ client }, {}),
      (page) =>
        page.VpcPeeringConnections?.filter(({ Status }) => !DELETED_STATES.has(Status?.Code))
          .length,
    ),
  networkAcls: (client: EC2Client) =>
    countPages(paginateDescribeNetworkAcls({ client }, {}), (page) => page.NetworkAcls?.length),
  securityGroups: (client: EC2Client) =>
    countPages(
      paginateDescribeSecurityGroups({ client }, {}),
      (page) => page.SecurityGroups?.length,
    ),
  // These three describe calls have no pages either
  customerGateways: async (client: EC2Client) =>
    countLive((await client.send(new DescribeCustomerGatewaysCommand({}))).CustomerGateways),
  virtualPrivateGateways: async (client: EC2Client) =>
    countLive((await client.send(new DescribeVpnGatewaysCommand({}))).VpnGateways),
  vpnConnections: async (client: EC2Client) =>
    countLive((await client.send(new DescribeVpnConnectionsCommand({}))).VpnConnections),
  runningInstances: (client: EC2Client) =>
    countPages(
      paginateDescribeInstances(
        { client },
        { Filters: [{ Name: 'instance-state-name', Values: ['running'] }] },
      ),
      (page) => page.Reservations?.flatMap((reservation) => reservation.Instances ?? []).length,
    ),
} satisfies Record<string, (client: EC2Client) => Promise<number>>;

export type VpcDashboardResources = Record<keyof typeof COUNTERS, number>;

export async function getDashboardResources(client: EC2Client): Promise<VpcDashboardResources> {
  const counts = await Promise.all(
    Object.entries(COUNTERS).map(async ([key, count]) => [key, await count(client)] as const),
  );
  return Object.fromEntries(counts) as VpcDashboardResources;
}
