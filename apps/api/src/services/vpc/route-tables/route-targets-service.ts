import {
  type EC2Client,
  paginateDescribeInstances,
  paginateDescribeInternetGateways,
  paginateDescribeNatGateways,
  paginateDescribeNetworkInterfaces,
} from '@aws-sdk/client-ec2';
import { nameFromTags } from '../../ec2/ec2-mappers.js';
import { describeRouteTable } from './route-tables-service.js';

/** NAT gateways in these states cannot carry traffic, so Edit routes does not offer them. */
const GONE_NAT_STATES = new Set(['deleting', 'deleted', 'failed']);
/** Every instance state but terminated and shutting-down. */
const LIVE_INSTANCE_STATES = ['pending', 'running', 'stopping', 'stopped'];

/** One choice of the target select of Edit routes. */
export interface RouteTargetOption {
  id: string;
  name: string | null;
  /** The resource's state or status, for the option's description. */
  state: string | null;
}

export interface RouteTargets {
  internetGateways: RouteTargetOption[];
  natGateways: RouteTargetOption[];
  networkInterfaces: RouteTargetOption[];
  instances: RouteTargetOption[];
}

async function collect<Page>(
  pages: AsyncIterable<Page>,
  toOptions: (page: Page) => RouteTargetOption[],
): Promise<RouteTargetOption[]> {
  const options: RouteTargetOption[] = [];
  for await (const page of pages) options.push(...toOptions(page));
  return options;
}

/** The resources of the route table's VPC that a route can target. */
export async function listRouteTargets(
  client: EC2Client,
  routeTableId: string,
): Promise<RouteTargets> {
  const table = await describeRouteTable(client, routeTableId);
  const vpcFilter = [{ Name: 'vpc-id', Values: [table.VpcId ?? ''] }];
  const [internetGateways, natGateways, networkInterfaces, instances] = await Promise.all([
    collect(
      paginateDescribeInternetGateways(
        { client },
        { Filters: [{ Name: 'attachment.vpc-id', Values: [table.VpcId ?? ''] }] },
      ),
      (page) =>
        (page.InternetGateways ?? []).map((gateway) => ({
          id: gateway.InternetGatewayId ?? '',
          name: nameFromTags(gateway.Tags),
          state: 'attached',
        })),
    ),
    // DescribeNatGateways names its filter list "Filter", not "Filters"
    collect(paginateDescribeNatGateways({ client }, { Filter: vpcFilter }), (page) =>
      (page.NatGateways ?? [])
        .filter((gateway) => !GONE_NAT_STATES.has(gateway.State ?? ''))
        .map((gateway) => ({
          id: gateway.NatGatewayId ?? '',
          name: nameFromTags(gateway.Tags),
          state: gateway.State ?? null,
        })),
    ),
    collect(paginateDescribeNetworkInterfaces({ client }, { Filters: vpcFilter }), (page) =>
      (page.NetworkInterfaces ?? []).map((networkInterface) => ({
        id: networkInterface.NetworkInterfaceId ?? '',
        name: nameFromTags(networkInterface.TagSet) ?? (networkInterface.Description || null),
        state: networkInterface.Status ?? null,
      })),
    ),
    collect(
      paginateDescribeInstances(
        { client },
        {
          Filters: [...vpcFilter, { Name: 'instance-state-name', Values: LIVE_INSTANCE_STATES }],
        },
      ),
      (page) =>
        (page.Reservations ?? []).flatMap((reservation) =>
          (reservation.Instances ?? []).map((instance) => ({
            id: instance.InstanceId ?? '',
            name: nameFromTags(instance.Tags),
            state: instance.State?.Name ?? null,
          })),
        ),
    ),
  ]);
  return { internetGateways, natGateways, networkInterfaces, instances };
}
