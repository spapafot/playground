import {
  type AutoScalingClient,
  paginateDescribeAutoScalingGroups,
} from '@aws-sdk/client-auto-scaling';
import {
  type AccountAttribute,
  DescribeAccountAttributesCommand,
  DescribeAddressesCommand,
  DescribeKeyPairsCommand,
  DescribePlacementGroupsCommand,
  type EC2Client,
  paginateDescribeCapacityReservations,
  paginateDescribeHosts,
  paginateDescribeInstances,
  paginateDescribeSecurityGroups,
  paginateDescribeSnapshots,
  paginateDescribeVolumes,
} from '@aws-sdk/client-ec2';
import {
  type ElasticLoadBalancingClient,
  paginateDescribeLoadBalancers as paginateDescribeClassicLoadBalancers,
} from '@aws-sdk/client-elastic-load-balancing';
import {
  type ElasticLoadBalancingV2Client,
  paginateDescribeLoadBalancers,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import type { Ec2Context } from '../ec2-context.js';

const RUNNING_STATE = 'running';
const TERMINATED_STATE = 'terminated';
const DELETED_PLACEMENT_GROUP_STATE = 'deleted';
/** Hosts and reservations stay listed after their end. */
const RELEASED_HOST_STATES = new Set<string | undefined>([
  'released',
  'released-permanent-failure',
]);
const ENDED_RESERVATION_STATES = new Set<string | undefined>([
  'cancelled',
  'expired',
  'failed',
  'payment-failed',
  'unsupported',
]);
const DEFAULT_VPC_ATTRIBUTE = 'default-vpc';
// DescribeAccountAttributes says "none" when the Region has no default VPC
const NO_DEFAULT_VPC = 'none';

/** The Resources counters of the EC2 Dashboard. */
export interface ResourceCounts {
  runningInstances: number;
  /** Every instance that is not terminated. */
  instances: number;
  autoScalingGroups: number;
  /** Capacity Reservations that have not ended. */
  capacityReservations: number;
  /** Hosts that are not released. */
  dedicatedHosts: number;
  elasticIps: number;
  keyPairs: number;
  /** Application, Network and Gateway Load Balancers plus Classic Load Balancers. */
  loadBalancers: number;
  placementGroups: number;
  securityGroups: number;
  /** Snapshots owned by this account. */
  snapshots: number;
  volumes: number;
}

export interface AccountAttributes {
  defaultVpcId: string | null;
}

export function toAccountAttributes(attributes: readonly AccountAttribute[]): AccountAttributes {
  const defaultVpc = attributes.find(
    (attribute) => attribute.AttributeName === DEFAULT_VPC_ATTRIBUTE,
  )?.AttributeValues?.[0]?.AttributeValue;
  return { defaultVpcId: defaultVpc && defaultVpc !== NO_DEFAULT_VPC ? defaultVpc : null };
}

async function countPages<Page>(
  pages: AsyncIterable<Page>,
  itemsOf: (page: Page) => readonly unknown[] | undefined,
): Promise<number> {
  let count = 0;
  for await (const page of pages) count += itemsOf(page)?.length ?? 0;
  return count;
}

/** Running and not-terminated instances in one pass over DescribeInstances. */
async function countInstances(
  client: EC2Client,
): Promise<{ runningInstances: number; instances: number }> {
  let runningInstances = 0;
  let instances = 0;
  for await (const page of paginateDescribeInstances({ client }, {})) {
    for (const instance of (page.Reservations ?? []).flatMap((item) => item.Instances ?? [])) {
      const state = instance.State?.Name;
      if (state === RUNNING_STATE) runningInstances += 1;
      if (state !== TERMINATED_STATE) instances += 1;
    }
  }
  return { runningInstances, instances };
}

async function countLoadBalancers(
  elbv2: ElasticLoadBalancingV2Client,
  elb: ElasticLoadBalancingClient,
): Promise<number> {
  const [current, classic] = await Promise.all([
    countPages(paginateDescribeLoadBalancers({ client: elbv2 }, {}), (page) => page.LoadBalancers),
    countPages(
      paginateDescribeClassicLoadBalancers({ client: elb }, {}),
      (page) => page.LoadBalancerDescriptions,
    ),
  ]);
  return current + classic;
}

async function countPlacementGroups(client: EC2Client): Promise<number> {
  const response = await client.send(new DescribePlacementGroupsCommand({}));
  return (response.PlacementGroups ?? []).filter(
    (group) => group.State !== DELETED_PLACEMENT_GROUP_STATE,
  ).length;
}

function countAutoScalingGroups(client: AutoScalingClient): Promise<number> {
  return countPages(
    paginateDescribeAutoScalingGroups({ client }, {}),
    (page) => page.AutoScalingGroups,
  );
}

export function createDashboardService(clients: Ec2Context) {
  async function getResourceCounts(): Promise<ResourceCounts> {
    const ec2 = clients.ec2();
    const [
      instanceCounts,
      autoScalingGroups,
      capacityReservations,
      dedicatedHosts,
      elasticIps,
      keyPairs,
      loadBalancers,
      placementGroups,
      securityGroups,
      snapshots,
      volumes,
    ] = await Promise.all([
      countInstances(ec2),
      countAutoScalingGroups(clients.autoScaling()),
      countPages(paginateDescribeCapacityReservations({ client: ec2 }, {}), (page) =>
        page.CapacityReservations?.filter(
          (reservation) => !ENDED_RESERVATION_STATES.has(reservation.State),
        ),
      ),
      countPages(paginateDescribeHosts({ client: ec2 }, {}), (page) =>
        page.Hosts?.filter((host) => !RELEASED_HOST_STATES.has(host.State)),
      ),
      ec2
        .send(new DescribeAddressesCommand({}))
        .then((response) => response.Addresses?.length ?? 0),
      ec2.send(new DescribeKeyPairsCommand({})).then((response) => response.KeyPairs?.length ?? 0),
      countLoadBalancers(clients.elbv2(), clients.elb()),
      countPlacementGroups(ec2),
      countPages(
        paginateDescribeSecurityGroups({ client: ec2 }, {}),
        (page) => page.SecurityGroups,
      ),
      countPages(
        paginateDescribeSnapshots({ client: ec2 }, { OwnerIds: ['self'] }),
        (page) => page.Snapshots,
      ),
      countPages(paginateDescribeVolumes({ client: ec2 }, {}), (page) => page.Volumes),
    ]);
    return {
      ...instanceCounts,
      autoScalingGroups,
      capacityReservations,
      dedicatedHosts,
      elasticIps,
      keyPairs,
      loadBalancers,
      placementGroups,
      securityGroups,
      snapshots,
      volumes,
    };
  }

  async function getAccountAttributes(): Promise<AccountAttributes> {
    const response = await clients.ec2().send(new DescribeAccountAttributesCommand({}));
    return toAccountAttributes(response.AccountAttributes ?? []);
  }

  return { getResourceCounts, getAccountAttributes };
}

export type DashboardService = ReturnType<typeof createDashboardService>;
