import { Hono } from 'hono';
import { createDashboardRoutes } from './dashboard/routes.js';
import { createCustomerGatewaysRoutes } from './customer-gateways/routes.js';
import { createClientVpnEndpointsRoutes } from './client-vpn/routes.js';
import { createDhcpOptionSetsRoutes } from './dhcp-option-sets/routes.js';
import { createEgressOnlyGatewaysRoutes } from './egress-only-gateways/routes.js';
import { createEncryptionControlsRoutes } from './encryption-controls/routes.js';
import { createEndpointServicesRoutes } from './endpoint-services/routes.js';
import { createEndpointsRoutes } from './endpoints/routes.js';
import { createFlowLogsRoutes, createServiceRolesRoutes } from './flow-logs/routes.js';
import { createInternetGatewaysRoutes } from './internet-gateways/routes.js';
import { createNatGatewaysRoutes } from './nat-gateways/routes.js';
import { createNetworkAclsRoutes } from './network-acls/routes.js';
import { createPeeringConnectionsRoutes } from './peering-connections/routes.js';
import { createPrefixListsRoutes } from './prefix-lists/routes.js';
import { createRouteServersRoutes } from './route-servers/routes.js';
import { createRouteTablesRoutes } from './route-tables/routes.js';
import { createSubnetsRoutes } from './subnets/routes.js';
import {
  createTrafficMirrorFiltersRoutes,
  createTrafficMirrorSessionsRoutes,
  createTrafficMirrorTargetsRoutes,
} from './traffic-mirroring/routes.js';
import { createVirtualPrivateGatewaysRoutes } from './virtual-private-gateways/routes.js';
import { createTransitGatewayAttachmentsRoutes } from './transit-gateway-attachments/routes.js';
import { createTransitGatewayRouteTablesRoutes } from './transit-gateway-route-tables/routes.js';
import { createTransitGatewaysRoutes } from './transit-gateways/routes.js';
import { createVpnConnectionsRoutes } from './vpn-connections/routes.js';
import { createNamesRoutes } from './names/routes.js';
import type { VpcAreaRoutes, VpcContext } from './vpc-context.js';
import { createVpcWorkflowsRoutes } from './vpc-workflows/routes.js';
import { createVpcsRoutes } from './vpcs/routes.js';

/** Each area owns one folder and is mounted at /api/vpc/<area>. */
const AREA_ROUTES: ReadonlyArray<readonly [area: string, createRoutes: VpcAreaRoutes]> = [
  ['dashboard', createDashboardRoutes],
  ['vpcs', createVpcsRoutes],
  ['encryption-controls', createEncryptionControlsRoutes],
  ['vpc-workflows', createVpcWorkflowsRoutes],
  ['subnets', createSubnetsRoutes],
  ['route-tables', createRouteTablesRoutes],
  ['internet-gateways', createInternetGatewaysRoutes],
  ['egress-only-internet-gateways', createEgressOnlyGatewaysRoutes],
  ['dhcp-option-sets', createDhcpOptionSetsRoutes],
  ['managed-prefix-lists', createPrefixListsRoutes],
  ['nat-gateways', createNatGatewaysRoutes],
  ['peering-connections', createPeeringConnectionsRoutes],
  ['route-servers', createRouteServersRoutes],
  ['network-acls', createNetworkAclsRoutes],
  ['endpoints', createEndpointsRoutes],
  ['endpoint-services', createEndpointServicesRoutes],
  ['customer-gateways', createCustomerGatewaysRoutes],
  ['virtual-private-gateways', createVirtualPrivateGatewaysRoutes],
  ['vpn-connections', createVpnConnectionsRoutes],
  ['client-vpn-endpoints', createClientVpnEndpointsRoutes],
  ['transit-gateways', createTransitGatewaysRoutes],
  ['transit-gateway-attachments', createTransitGatewayAttachmentsRoutes],
  ['transit-gateway-route-tables', createTransitGatewayRouteTablesRoutes],
  ['traffic-mirror-sessions', createTrafficMirrorSessionsRoutes],
  ['traffic-mirror-targets', createTrafficMirrorTargetsRoutes],
  ['traffic-mirror-filters', createTrafficMirrorFiltersRoutes],
  ['flow-logs', createFlowLogsRoutes],
  ['service-roles', createServiceRolesRoutes],
  ['names', createNamesRoutes],
];

export const VPC_AREAS = AREA_ROUTES.map(([area]) => area);

export function createVpcRoutes(context: VpcContext): Hono {
  const routes = new Hono();
  for (const [area, createRoutes] of AREA_ROUTES) {
    routes.route(`/${area}`, createRoutes(context));
  }
  return routes;
}
