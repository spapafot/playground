import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '../../api/queries';
import { removeQueriesOnceUnused } from '../../api/remove-queries-once-unused';

/** The second segment of every VPC query key; one per area folder with data of its own. */
export const VPC_QUERY_AREAS = [
  'dashboard',
  'vpcs',
  'encryption-controls',
  'subnets',
  'route-tables',
  'internet-gateways',
  'availability-zones',
  'egress-only-gateways',
  'dhcp-option-sets',
  'prefix-lists',
  'nat-gateways',
  'peering-connections',
  'route-servers',
  'network-acls',
  'endpoints',
  'endpoint-services',
  'customer-gateways',
  'virtual-private-gateways',
  'vpn-connections',
  'client-vpn-endpoints',
  'transit-gateways',
  'transit-gateway-attachments',
  'transit-gateway-route-tables',
  'traffic-mirror-sessions',
  'traffic-mirror-targets',
  'traffic-mirror-filters',
  'flow-logs',
] as const;
export type VpcQueryArea = (typeof VPC_QUERY_AREAS)[number];

/** EC2's VPC, subnet and security group pickers, which VPC changes make stale. */
const EC2_NETWORK_KEY = ['ec2', 'network'] as const;

/**
 * Every VPC query key is ['vpc', <area>, ...]. Keep finer keys in the area's own queries file
 * under its prefix, so another area can refresh it without knowing its shape: attaching an
 * internet gateway invalidates ['vpc', 'vpcs'], and every VPC query below it.
 */
export const vpcQueryKeys = {
  all: ['vpc'] as const,
  area: (area: VpcQueryArea) => ['vpc', area] as const,
  /** One resource of an area by its ID, for example ['vpc', 'subnets', 'subnet-0abc']. */
  resource: (area: VpcQueryArea, id: string) => ['vpc', area, id] as const,
};

/**
 * Refreshes whole areas after a change that shows up in several of them, plus the dashboard
 * counts, the Console Home counts and EC2's network pickers.
 */
export async function invalidateVpcAreas(
  queryClient: QueryClient,
  areas: readonly VpcQueryArea[],
): Promise<void> {
  const keys: ReadonlyArray<readonly unknown[]> = [
    ...areas.map((area) => vpcQueryKeys.area(area)),
    vpcQueryKeys.area('dashboard'),
    EC2_NETWORK_KEY,
    queryKeys.services,
  ];
  await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

/**
 * Refreshes an area after a delete, except the deleted resources' own queries: a detail page or
 * split panel that is still mounted would refetch them and flash "not found" before it closes.
 * otherAreas are refreshed whole, with the dashboard counts and EC2's network pickers.
 */
export async function invalidateAfterDelete(
  queryClient: QueryClient,
  area: VpcQueryArea,
  deletedIds: readonly string[],
  otherAreas: readonly VpcQueryArea[],
): Promise<void> {
  const deleted = new Set(deletedIds);
  for (const id of deletedIds)
    removeQueriesOnceUnused(queryClient, vpcQueryKeys.resource(area, id));
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: vpcQueryKeys.area(area),
      predicate: ({ queryKey }) => !deleted.has(String(queryKey[2])),
    }),
    invalidateVpcAreas(queryClient, otherAreas),
  ]);
}
