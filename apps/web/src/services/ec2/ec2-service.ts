import { SERVICE_ICONS } from '../../components/service-icons';
import type { ServiceDefinition } from '../types';
import { autoScalingGroupsRoutes } from './auto-scaling-groups/auto-scaling-groups-routes';
import { capacityReservationPaths } from './capacity-reservations/capacity-reservations-paths';
import { capacityReservationsRoutes } from './capacity-reservations/capacity-reservations-routes';
import { dashboardRoutes } from './dashboard/dashboard-routes';
import { dedicatedHostPaths } from './dedicated-hosts/dedicated-hosts-paths';
import { dedicatedHostsRoutes } from './dedicated-hosts/dedicated-hosts-routes';
import { EC2_BASE_PATH, ec2Paths } from './ec2-paths';
import { elasticIpsRoutes } from './elastic-ips/elastic-ips-routes';
import { imagesRoutes } from './images/images-routes';
import { instanceTypesRoutes } from './instance-types/instance-types-routes';
import { instancesRoutes } from './instances/instances-routes';
import { keyPairsRoutes } from './key-pairs/key-pairs-routes';
import { launchTemplatesRoutes } from './launch-templates/launch-templates-routes';
import { launchRoutes } from './launch/launch-routes';
import { loadBalancersRoutes } from './load-balancers/load-balancers-routes';
import { networkInterfacesRoutes } from './network-interfaces/network-interfaces-routes';
import { placementGroupsRoutes } from './placement-groups/placement-groups-routes';
import { recycleBinRoutes } from './recycle-bin/recycle-bin-routes';
import { reservedInstancesPaths } from './reserved-instances/reserved-instances-paths';
import { reservedInstancesRoutes } from './reserved-instances/reserved-instances-routes';
import { securityGroupsRoutes } from './security-groups/security-groups-routes';
import { settingsRoutes } from './settings/settings-routes';
import { snapshotsRoutes } from './snapshots/snapshots-routes';
import { spotRequestPaths } from './spot-requests/spot-requests-paths';
import { spotRequestsRoutes } from './spot-requests/spot-requests-routes';
import { targetGroupsRoutes } from './target-groups/target-groups-routes';
import { trustStoresRoutes } from './trust-stores/trust-stores-routes';
import { volumesRoutes } from './volumes/volumes-routes';

/**
 * The console's side navigation, keeping only what Playground builds: AWS Global View, Events,
 * Savings Plans, UltraServers, Capacity Manager and Lifecycle Manager are left out
 * (docs/screens/ec2.md).
 */
const EC2_NAV_ITEMS: ServiceDefinition['navItems'] = [
  { type: 'link', text: 'Dashboard', href: ec2Paths.dashboard },
  {
    type: 'section',
    text: 'Instances',
    defaultExpanded: true,
    items: [
      { type: 'link', text: 'Instances', href: ec2Paths.instances },
      { type: 'link', text: 'Instance Types', href: ec2Paths.instanceTypes },
      { type: 'link', text: 'Launch Templates', href: ec2Paths.launchTemplates },
      { type: 'link', text: 'Spot Requests', href: spotRequestPaths.list },
      { type: 'link', text: 'Reserved Instances', href: reservedInstancesPaths.list },
      { type: 'link', text: 'Dedicated Hosts', href: dedicatedHostPaths.list },
      { type: 'link', text: 'Capacity Reservations', href: capacityReservationPaths.list },
    ],
  },
  {
    type: 'section',
    text: 'Images',
    defaultExpanded: true,
    items: [
      { type: 'link', text: 'AMIs', href: ec2Paths.amis },
      { type: 'link', text: 'AMI Catalog', href: ec2Paths.amiCatalog },
    ],
  },
  {
    type: 'section',
    text: 'Elastic Block Store',
    defaultExpanded: true,
    items: [
      { type: 'link', text: 'Volumes', href: ec2Paths.volumes },
      { type: 'link', text: 'Snapshots', href: ec2Paths.snapshots },
    ],
  },
  {
    type: 'section',
    text: 'Network & Security',
    defaultExpanded: true,
    items: [
      { type: 'link', text: 'Security Groups', href: ec2Paths.securityGroups },
      { type: 'link', text: 'Elastic IPs', href: ec2Paths.elasticIps },
      { type: 'link', text: 'Placement Groups', href: ec2Paths.placementGroups },
      { type: 'link', text: 'Key Pairs', href: ec2Paths.keyPairs },
      { type: 'link', text: 'Network Interfaces', href: ec2Paths.networkInterfaces },
    ],
  },
  {
    type: 'section',
    text: 'Load Balancing',
    defaultExpanded: true,
    items: [
      { type: 'link', text: 'Load Balancers', href: ec2Paths.loadBalancers },
      { type: 'link', text: 'Target Groups', href: ec2Paths.targetGroups },
      { type: 'link', text: 'Trust Stores', href: ec2Paths.trustStores },
    ],
  },
  {
    type: 'section',
    text: 'Auto Scaling',
    defaultExpanded: true,
    items: [{ type: 'link', text: 'Auto Scaling Groups', href: ec2Paths.autoScalingGroups }],
  },
  { type: 'divider' },
  { type: 'link', text: 'Settings', href: ec2Paths.settings },
];

export const ec2Service: ServiceDefinition = {
  id: 'ec2',
  name: 'EC2',
  fullName: 'EC2',
  documentTitleName: 'EC2',
  description: 'Virtual Servers in the Cloud',
  category: 'Compute',
  icon: SERVICE_ICONS.ec2,
  basePath: EC2_BASE_PATH,
  homePath: ec2Paths.instances,
  navItems: EC2_NAV_ITEMS,
  // Each area owns its route file. The order matters where paths overlap: launch before
  // instances (/ec2/instances/launch against /ec2/instances/:instanceId).
  routes: [
    ...dashboardRoutes,
    ...launchRoutes,
    ...instancesRoutes,
    ...instanceTypesRoutes,
    ...launchTemplatesRoutes,
    ...spotRequestsRoutes,
    ...reservedInstancesRoutes,
    ...dedicatedHostsRoutes,
    ...capacityReservationsRoutes,
    ...imagesRoutes,
    ...volumesRoutes,
    ...snapshotsRoutes,
    ...recycleBinRoutes,
    ...securityGroupsRoutes,
    ...elasticIpsRoutes,
    ...placementGroupsRoutes,
    ...keyPairsRoutes,
    ...networkInterfacesRoutes,
    ...loadBalancersRoutes,
    ...targetGroupsRoutes,
    ...trustStoresRoutes,
    ...autoScalingGroupsRoutes,
    ...settingsRoutes,
  ],
};
