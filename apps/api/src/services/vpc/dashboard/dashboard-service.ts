import {
  DescribeAddressesCommand,
  type EC2Client,
  paginateDescribeInstances,
  paginateDescribeInternetGateways,
  paginateDescribeRouteTables,
  paginateDescribeSecurityGroups,
  paginateDescribeSubnets,
  paginateDescribeVpcs,
} from '@aws-sdk/client-ec2';

/** The "Resources by Region" counters Playground has a page for, in the console's order. */
export interface VpcDashboardResources {
  vpcs: number;
  subnets: number;
  routeTables: number;
  internetGateways: number;
  elasticIps: number;
  securityGroups: number;
  runningInstances: number;
}

async function countPages<Page>(
  pages: AsyncIterable<Page>,
  countPage: (page: Page) => number,
): Promise<number> {
  let total = 0;
  for await (const page of pages) total += countPage(page);
  return total;
}

export async function countVpcs(client: EC2Client): Promise<number> {
  return countPages(paginateDescribeVpcs({ client }, {}), (page) => page.Vpcs?.length ?? 0);
}

// DescribeAddresses is not paginated: it returns every address at once
async function countElasticIps(client: EC2Client): Promise<number> {
  const output = await client.send(new DescribeAddressesCommand({}));
  return output.Addresses?.length ?? 0;
}

export async function getDashboardResources(client: EC2Client): Promise<VpcDashboardResources> {
  const [vpcs, subnets, routeTables, internetGateways, elasticIps, securityGroups, running] =
    await Promise.all([
      countVpcs(client),
      countPages(paginateDescribeSubnets({ client }, {}), (page) => page.Subnets?.length ?? 0),
      countPages(
        paginateDescribeRouteTables({ client }, {}),
        (page) => page.RouteTables?.length ?? 0,
      ),
      countPages(
        paginateDescribeInternetGateways({ client }, {}),
        (page) => page.InternetGateways?.length ?? 0,
      ),
      countElasticIps(client),
      countPages(
        paginateDescribeSecurityGroups({ client }, {}),
        (page) => page.SecurityGroups?.length ?? 0,
      ),
      countPages(
        paginateDescribeInstances(
          { client },
          { Filters: [{ Name: 'instance-state-name', Values: ['running'] }] },
        ),
        (page) =>
          (page.Reservations ?? []).reduce(
            (sum, reservation) => sum + (reservation.Instances?.length ?? 0),
            0,
          ),
      ),
    ]);
  return {
    vpcs,
    subnets,
    routeTables,
    internetGateways,
    elasticIps,
    securityGroups,
    runningInstances: running,
  };
}
