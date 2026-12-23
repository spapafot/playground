import { SERVICE_ICONS } from '../../components/service-icons';
import { ec2Paths } from '../ec2/ec2-paths';
import type { ServiceDefinition } from '../types';
import { createVpcRoutes } from './create-vpc/create-vpc-routes';
import { customerGatewaysRoutes } from './customer-gateways/customer-gateways-routes';
import { dashboardRoutes } from './dashboard/dashboard-routes';
import { dhcpOptionSetsRoutes } from './dhcp-option-sets/dhcp-option-sets-routes';
import { egressOnlyGatewaysRoutes } from './egress-only-gateways/egress-only-gateways-routes';
import { encryptionControlsRoutes } from './encryption-controls/encryption-controls-routes';
import { endpointServicesRoutes } from './endpoint-services/endpoint-services-routes';
import { endpointsRoutes } from './endpoints/endpoints-routes';
import { flowLogsRoutes } from './flow-logs/flow-logs-routes';
import { internetGatewaysRoutes } from './internet-gateways/internet-gateways-routes';
import { networkAclsRoutes } from './network-acls/network-acls-routes';
import { natGatewaysRoutes } from './nat-gateways/nat-gateways-routes';
import { peeringConnectionsRoutes } from './peering-connections/peering-connections-routes';
import { prefixListsRoutes } from './prefix-lists/prefix-lists-routes';
import { routeServersRoutes } from './route-servers/route-servers-routes';
import { routeTablesRoutes } from './route-tables/route-tables-routes';
import { subnetsRoutes } from './subnets/subnets-routes';
import { transitGatewayAttachmentsRoutes } from './transit-gateway-attachments/attachments-routes';
import { transitGatewayRouteTablesRoutes } from './transit-gateway-route-tables/route-tables-routes';
import { transitGatewaysRoutes } from './transit-gateways/transit-gateways-routes';
import { virtualPrivateGatewaysRoutes } from './virtual-private-gateways/virtual-private-gateways-routes';
import { vpnConnectionsRoutes } from './vpn-connections/vpn-connections-routes';
import { VpcFilterSlot } from './vpc-filter/VpcFilterSlot';
import {
  customerGatewayPaths,
  dhcpOptionSetPaths,
  egressOnlyGatewayPaths,
  endpointPaths,
  endpointServicePaths,
  natGatewayPaths,
  networkAclPaths,
  peeringConnectionPaths,
  prefixListPaths,
  routeServerPaths,
  transitGatewayAttachmentPaths,
  transitGatewayPaths,
  transitGatewayRouteTablePaths,
  virtualPrivateGatewayPaths,
  vpnConnectionPaths,
  VPC_BASE_PATH,
  vpcPaths,
} from './vpc-paths';
import { vpcsRoutes } from './vpcs/vpcs-routes';

/**
 * The console's side navigation, keeping only what Playground builds. Elastic IPs and Security
 * groups open the EC2 pages, which the console lists in both navigations. AWS Global View and
 * every other section are left out (docs/screens/vpc.md).
 */
const VPC_NAV_ITEMS: ServiceDefinition['navItems'] = [
  {
    type: 'section',
    text: 'Virtual private cloud',
    defaultExpanded: true,
    items: [
      { type: 'link', text: 'Your VPCs', href: vpcPaths.vpcs },
      { type: 'link', text: 'Subnets', href: vpcPaths.subnets },
      { type: 'link', text: 'Route tables', href: vpcPaths.routeTables },
      { type: 'link', text: 'Internet gateways', href: vpcPaths.internetGateways },
      {
        type: 'link',
        text: 'Egress-only internet gateways',
        href: egressOnlyGatewayPaths.list,
      },
      { type: 'link', text: 'DHCP option sets', href: dhcpOptionSetPaths.list },
      { type: 'link', text: 'Elastic IPs', href: ec2Paths.elasticIps },
      { type: 'link', text: 'Managed prefix lists', href: prefixListPaths.list },
      { type: 'link', text: 'NAT gateways', href: natGatewayPaths.list },
      { type: 'link', text: 'Peering connections', href: peeringConnectionPaths.list },
      { type: 'link', text: 'Route servers', href: routeServerPaths.list },
    ],
  },
  {
    type: 'section',
    text: 'Security',
    defaultExpanded: true,
    items: [
      { type: 'link', text: 'Network ACLs', href: networkAclPaths.list },
      { type: 'link', text: 'Security groups', href: ec2Paths.securityGroups },
    ],
  },
  {
    type: 'section',
    text: 'PrivateLink and Lattice',
    defaultExpanded: true,
    items: [
      { type: 'link', text: 'Endpoints', href: endpointPaths.list },
      { type: 'link', text: 'Endpoint services', href: endpointServicePaths.list },
    ],
  },
  {
    type: 'section',
    text: 'Virtual private network (VPN)',
    defaultExpanded: true,
    items: [
      { type: 'link', text: 'Customer gateways', href: customerGatewayPaths.list },
      { type: 'link', text: 'Virtual private gateways', href: virtualPrivateGatewayPaths.list },
      { type: 'link', text: 'Site-to-Site VPN connections', href: vpnConnectionPaths.list },
    ],
  },
  {
    type: 'section',
    text: 'Transit gateways',
    defaultExpanded: true,
    items: [
      { type: 'link', text: 'Transit gateways', href: transitGatewayPaths.list },
      {
        type: 'link',
        text: 'Transit gateway attachments',
        href: transitGatewayAttachmentPaths.list,
      },
      {
        type: 'link',
        text: 'Transit gateway route tables',
        href: transitGatewayRouteTablePaths.list,
      },
    ],
  },
];

export const vpcService: ServiceDefinition = {
  id: 'vpc',
  name: 'VPC',
  fullName: 'VPC',
  navigationTitle: 'VPC dashboard',
  documentTitleName: 'VPC',
  description: 'Isolated Cloud Resources',
  category: 'Networking & Content Delivery',
  icon: SERVICE_ICONS.vpc,
  basePath: VPC_BASE_PATH,
  homePath: vpcPaths.dashboard,
  navItems: VPC_NAV_ITEMS,
  navigationItemsControl: VpcFilterSlot,
  // Each area owns its route file. Create VPC comes before the VPC routes, because
  // /vpc/vpcs/create would otherwise match /vpc/vpcs/:vpcId. So do the encryption controls.
  routes: [
    ...dashboardRoutes,
    ...createVpcRoutes,
    ...encryptionControlsRoutes,
    ...vpcsRoutes,
    ...subnetsRoutes,
    ...routeTablesRoutes,
    ...internetGatewaysRoutes,
    ...egressOnlyGatewaysRoutes,
    ...dhcpOptionSetsRoutes,
    ...prefixListsRoutes,
    ...natGatewaysRoutes,
    ...peeringConnectionsRoutes,
    ...routeServersRoutes,
    ...networkAclsRoutes,
    ...endpointsRoutes,
    ...endpointServicesRoutes,
    ...customerGatewaysRoutes,
    ...virtualPrivateGatewaysRoutes,
    ...vpnConnectionsRoutes,
    ...transitGatewaysRoutes,
    ...transitGatewayAttachmentsRoutes,
    ...transitGatewayRouteTablesRoutes,
    ...flowLogsRoutes,
  ],
};
