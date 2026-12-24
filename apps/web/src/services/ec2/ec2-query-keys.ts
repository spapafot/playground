import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '../../api/queries';

/** The second segment of every EC2 query key; one per area folder with data of its own. */
export type Ec2QueryArea =
  | 'instances'
  | 'instance-types'
  | 'launch-templates'
  | 'spot-requests'
  | 'reserved-instances'
  | 'dedicated-hosts'
  | 'capacity-reservations'
  | 'images'
  | 'volumes'
  | 'snapshots'
  | 'security-groups'
  | 'key-pairs'
  | 'elastic-ips'
  | 'network-interfaces'
  | 'placement-groups'
  | 'load-balancers'
  | 'target-groups'
  | 'trust-stores'
  | 'recycle-bin'
  | 'auto-scaling-groups'
  | 'settings'
  | 'dashboard'
  | 'network'
  | 'tags';

const SECURITY_GROUP_OPTIONS_KEY = ['ec2', 'network', 'security-groups'] as const;

/**
 * Every EC2 query key is ['ec2', <area>, ...]. Keep finer keys in the area's own queries file
 * under its prefix, so another area can refresh it without knowing its shape: attaching a volume
 * invalidates ['ec2', 'instances'], and every instance query below it.
 */
export const ec2QueryKeys = {
  all: ['ec2'] as const,
  area: (area: Ec2QueryArea) => ['ec2', area] as const,
  /** One resource of an area by its ID or name, for example ['ec2', 'volumes', 'vol-0abc']. */
  resource: (area: Ec2QueryArea, id: string) => ['ec2', area, id] as const,

  vpcs: ['ec2', 'network', 'vpcs'] as const,
  /** All subnets, or those of one VPC. */
  subnets: (vpcId?: string) => ['ec2', 'network', 'subnets', vpcId ?? 'all'] as const,
  availabilityZones: ['ec2', 'network', 'availability-zones'] as const,
  /** The security group lookup of the pickers, all or by VPC. */
  securityGroupOptions: (vpcId?: string) =>
    [...SECURITY_GROUP_OPTIONS_KEY, vpcId ?? 'all'] as const,
  tags: (resourceId: string) => ['ec2', 'tags', resourceId] as const,
  instanceTypes: ['ec2', 'instance-types'] as const,
};

/**
 * Refreshes whole areas after a change that shows up in several of them, plus the dashboard
 * counts. 'security-groups' refreshes the pickers' group lookup too.
 */
export async function invalidateEc2Areas(
  queryClient: QueryClient,
  areas: readonly Ec2QueryArea[],
): Promise<void> {
  const keys: ReadonlyArray<readonly unknown[]> = [
    ...areas.map((area) => ec2QueryKeys.area(area)),
    ...(areas.includes('security-groups') ? [SECURITY_GROUP_OPTIONS_KEY] : []),
    queryKeys.services,
  ];
  await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}
