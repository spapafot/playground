import { Hono } from 'hono';
import { createAutoScalingGroupsRoutes } from './auto-scaling-groups/routes.js';
import { createCapacityReservationsRoutes } from './capacity-reservations/routes.js';
import { createDashboardRoutes } from './dashboard/routes.js';
import { createDedicatedHostsRoutes } from './dedicated-hosts/routes.js';
import type { Ec2AreaRoutes, Ec2Context } from './ec2-context.js';
import { createElasticIpsRoutes } from './elastic-ips/routes.js';
import { createImagesRoutes } from './images/routes.js';
import { createInstanceTypesRoutes } from './instance-types/routes.js';
import { createInstancesRoutes } from './instances/routes.js';
import { createKeyPairsRoutes } from './key-pairs/routes.js';
import { createLaunchTemplatesRoutes } from './launch-templates/routes.js';
import { createLaunchRoutes } from './launch/routes.js';
import { createLoadBalancersRoutes } from './load-balancers/routes.js';
import { createNetworkInterfacesRoutes } from './network-interfaces/routes.js';
import { createNetworkRoutes } from './network/routes.js';
import { createPlacementGroupsRoutes } from './placement-groups/routes.js';
import { createRecycleBinRoutes } from './recycle-bin/routes.js';
import { createS3BucketsRoutes } from './s3-buckets/routes.js';
import { createReservedInstancesRoutes } from './reserved-instances/routes.js';
import { createSecurityGroupsRoutes } from './security-groups/routes.js';
import { createSettingsRoutes } from './settings/routes.js';
import { createSnapshotsRoutes } from './snapshots/routes.js';
import { createSpotRequestsRoutes } from './spot-requests/routes.js';
import { createTagsRoutes } from './tags/routes.js';
import { createTargetGroupsRoutes } from './target-groups/routes.js';
import { createTrustStoresRoutes } from './trust-stores/routes.js';
import { createVolumesRoutes } from './volumes/routes.js';

/** Each area owns one folder and is mounted at /api/ec2/<area>. */
const AREA_ROUTES: ReadonlyArray<readonly [area: string, createRoutes: Ec2AreaRoutes]> = [
  ['network', createNetworkRoutes],
  ['tags', createTagsRoutes],
  ['instance-types', createInstanceTypesRoutes],
  ['instances', createInstancesRoutes],
  ['launch', createLaunchRoutes],
  ['spot-requests', createSpotRequestsRoutes],
  ['reserved-instances', createReservedInstancesRoutes],
  ['dedicated-hosts', createDedicatedHostsRoutes],
  ['capacity-reservations', createCapacityReservationsRoutes],
  ['images', createImagesRoutes],
  ['volumes', createVolumesRoutes],
  ['snapshots', createSnapshotsRoutes],
  ['security-groups', createSecurityGroupsRoutes],
  ['key-pairs', createKeyPairsRoutes],
  ['elastic-ips', createElasticIpsRoutes],
  ['network-interfaces', createNetworkInterfacesRoutes],
  ['placement-groups', createPlacementGroupsRoutes],
  ['launch-templates', createLaunchTemplatesRoutes],
  ['load-balancers', createLoadBalancersRoutes],
  ['target-groups', createTargetGroupsRoutes],
  ['trust-stores', createTrustStoresRoutes],
  ['s3-buckets', createS3BucketsRoutes],
  ['recycle-bin', createRecycleBinRoutes],
  ['auto-scaling-groups', createAutoScalingGroupsRoutes],
  ['settings', createSettingsRoutes],
  ['dashboard', createDashboardRoutes],
];

export const EC2_AREAS = AREA_ROUTES.map(([area]) => area);

export function createEc2Routes(clients: Ec2Context): Hono {
  const routes = new Hono();
  for (const [area, createRoutes] of AREA_ROUTES) {
    routes.route(`/${area}`, createRoutes(clients));
  }
  return routes;
}
