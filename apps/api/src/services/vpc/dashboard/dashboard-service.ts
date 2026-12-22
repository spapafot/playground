import {
  DescribeAddressesCommand,
  type EC2Client,
  paginateDescribeInstances,
  paginateDescribeInternetGateways,
  paginateDescribeNatGateways,
  paginateDescribeNetworkAcls,
  paginateDescribeRouteTables,
  paginateDescribeSecurityGroups,
  paginateDescribeSubnets,
  paginateDescribeVpcs,
} from '@aws-sdk/client-ec2';

const DELETED_STATE = 'deleted';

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
  return (resources ?? []).filter((resource) => resource.State !== DELETED_STATE).length;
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
  // DescribeAddresses is not paginated: it returns every address at once
  elasticIps: async (client: EC2Client) =>
    (await client.send(new DescribeAddressesCommand({}))).Addresses?.length ?? 0,
  natGateways: (client: EC2Client) =>
    countPages(paginateDescribeNatGateways({ client }, {}), (page) => countLive(page.NatGateways)),
  networkAcls: (client: EC2Client) =>
    countPages(paginateDescribeNetworkAcls({ client }, {}), (page) => page.NetworkAcls?.length),
  securityGroups: (client: EC2Client) =>
    countPages(
      paginateDescribeSecurityGroups({ client }, {}),
      (page) => page.SecurityGroups?.length,
    ),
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
