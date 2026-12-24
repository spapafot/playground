export const VPC_BASE_PATH = '/vpc';

const VPCS_PATH = `${VPC_BASE_PATH}/vpcs`;
const SUBNETS_PATH = `${VPC_BASE_PATH}/subnets`;
const ROUTE_TABLES_PATH = `${VPC_BASE_PATH}/route-tables`;
const INTERNET_GATEWAYS_PATH = `${VPC_BASE_PATH}/internet-gateways`;

/** Detail page tabs kept in ?tab=, so a tab can be linked. */
export type VpcDetailTab = 'resource-map' | 'cidrs' | 'flow-logs' | 'tags';
export type SubnetDetailTab =
  'flow-logs' | 'route-table' | 'network-acl' | 'cidr-reservations' | 'tags';
export type RouteTableDetailTab =
  'routes' | 'subnet-associations' | 'edge-associations' | 'route-propagation' | 'tags';
export type InternetGatewayDetailTab = 'tags';

export const VPC_SEARCH_PARAMS = {
  tab: 'tab',
  /** Create VPC: "more" opens the "VPC and more" tile. */
  mode: 'mode',
  /** Create subnet and Create route table: the VPC to preselect. */
  vpcId: 'vpcId',
  /** Create transit gateway attachment and route table: the gateway to preselect. */
  transitGatewayId: 'transitGatewayId',
  /** Create endpoint: the endpoint service to connect to. */
  serviceName: 'serviceName',
  /** Create flow log: the VPCs, subnets or network interfaces, separated by commas. */
  resourceIds: 'resourceIds',
} as const;

export const CREATE_VPC_MORE_MODE = 'more';

function withQuery(path: string, query: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    if (value) search.set(name, value);
  }
  const text = search.toString();
  return text ? `${path}?${text}` : path;
}

/** One encoded path segment, so IDs never split a route. */
function child(parent: string, segment: string): string {
  return `${parent}/${encodeURIComponent(segment)}`;
}

/**
 * Every VPC route. Static segments ("create") are registered before the ID parameters, so
 * /vpc/vpcs/create never matches /vpc/vpcs/:vpcId.
 */
export const vpcPaths = {
  dashboard: `${VPC_BASE_PATH}/home`,

  vpcs: VPCS_PATH,
  createVpcPattern: `${VPCS_PATH}/create`,
  createVpc: (mode?: typeof CREATE_VPC_MORE_MODE) =>
    withQuery(`${VPCS_PATH}/create`, { [VPC_SEARCH_PARAMS.mode]: mode }),
  createVpcWorkflow: `${VPCS_PATH}/create/workflow`,
  vpcPattern: `${VPCS_PATH}/:vpcId`,
  vpc: (vpcId: string, tab?: VpcDetailTab) =>
    withQuery(child(VPCS_PATH, vpcId), { [VPC_SEARCH_PARAMS.tab]: tab }),
  editVpcSettingsPattern: `${VPCS_PATH}/:vpcId/edit-settings`,
  editVpcSettings: (vpcId: string) => `${child(VPCS_PATH, vpcId)}/edit-settings`,
  editVpcCidrsPattern: `${VPCS_PATH}/:vpcId/edit-cidrs`,
  editVpcCidrs: (vpcId: string) => `${child(VPCS_PATH, vpcId)}/edit-cidrs`,
  attachVpcInternetGatewayPattern: `${VPCS_PATH}/:vpcId/attach-internet-gateway`,
  attachVpcInternetGateway: (vpcId: string) => `${child(VPCS_PATH, vpcId)}/attach-internet-gateway`,
  attachVpcVirtualPrivateGatewayPattern: `${VPCS_PATH}/:vpcId/attach-virtual-private-gateway`,
  attachVpcVirtualPrivateGateway: (vpcId: string) =>
    `${child(VPCS_PATH, vpcId)}/attach-virtual-private-gateway`,

  subnets: SUBNETS_PATH,
  createSubnetPattern: `${SUBNETS_PATH}/create`,
  createSubnet: (vpcId?: string) =>
    withQuery(`${SUBNETS_PATH}/create`, { [VPC_SEARCH_PARAMS.vpcId]: vpcId }),
  subnetPattern: `${SUBNETS_PATH}/:subnetId`,
  subnet: (subnetId: string, tab?: SubnetDetailTab) =>
    withQuery(child(SUBNETS_PATH, subnetId), { [VPC_SEARCH_PARAMS.tab]: tab }),
  editSubnetSettingsPattern: `${SUBNETS_PATH}/:subnetId/edit-settings`,
  editSubnetSettings: (subnetId: string) => `${child(SUBNETS_PATH, subnetId)}/edit-settings`,
  editSubnetRouteTablePattern: `${SUBNETS_PATH}/:subnetId/edit-route-table-association`,
  editSubnetRouteTable: (subnetId: string) =>
    `${child(SUBNETS_PATH, subnetId)}/edit-route-table-association`,
  editSubnetNetworkAclPattern: `${SUBNETS_PATH}/:subnetId/edit-network-acl-association`,
  editSubnetNetworkAcl: (subnetId: string) =>
    `${child(SUBNETS_PATH, subnetId)}/edit-network-acl-association`,
  editSubnetIpv6CidrsPattern: `${SUBNETS_PATH}/:subnetId/edit-ipv6-cidrs`,
  editSubnetIpv6Cidrs: (subnetId: string) => `${child(SUBNETS_PATH, subnetId)}/edit-ipv6-cidrs`,
  editCidrReservationsPattern: `${SUBNETS_PATH}/:subnetId/edit-cidr-reservations`,
  editCidrReservations: (subnetId: string) =>
    `${child(SUBNETS_PATH, subnetId)}/edit-cidr-reservations`,

  routeTables: ROUTE_TABLES_PATH,
  createRouteTablePattern: `${ROUTE_TABLES_PATH}/create`,
  createRouteTable: (vpcId?: string) =>
    withQuery(`${ROUTE_TABLES_PATH}/create`, { [VPC_SEARCH_PARAMS.vpcId]: vpcId }),
  routeTablePattern: `${ROUTE_TABLES_PATH}/:routeTableId`,
  routeTable: (routeTableId: string, tab?: RouteTableDetailTab) =>
    withQuery(child(ROUTE_TABLES_PATH, routeTableId), { [VPC_SEARCH_PARAMS.tab]: tab }),
  editRoutesPattern: `${ROUTE_TABLES_PATH}/:routeTableId/edit-routes`,
  editRoutes: (routeTableId: string) => `${child(ROUTE_TABLES_PATH, routeTableId)}/edit-routes`,
  editSubnetAssociationsPattern: `${ROUTE_TABLES_PATH}/:routeTableId/edit-subnet-associations`,
  editSubnetAssociations: (routeTableId: string) =>
    `${child(ROUTE_TABLES_PATH, routeTableId)}/edit-subnet-associations`,
  editEdgeAssociationsPattern: `${ROUTE_TABLES_PATH}/:routeTableId/edit-edge-associations`,
  editEdgeAssociations: (routeTableId: string) =>
    `${child(ROUTE_TABLES_PATH, routeTableId)}/edit-edge-associations`,
  editRoutePropagationPattern: `${ROUTE_TABLES_PATH}/:routeTableId/edit-route-propagation`,
  editRoutePropagation: (routeTableId: string) =>
    `${child(ROUTE_TABLES_PATH, routeTableId)}/edit-route-propagation`,

  createFlowLogPattern: `${VPC_BASE_PATH}/flow-logs/create`,
  createFlowLog: (resourceIds: readonly string[]) =>
    withQuery(`${VPC_BASE_PATH}/flow-logs/create`, {
      [VPC_SEARCH_PARAMS.resourceIds]: resourceIds.join(','),
    }),

  internetGateways: INTERNET_GATEWAYS_PATH,
  createInternetGatewayPattern: `${INTERNET_GATEWAYS_PATH}/create`,
  createInternetGateway: `${INTERNET_GATEWAYS_PATH}/create`,
  internetGatewayPattern: `${INTERNET_GATEWAYS_PATH}/:internetGatewayId`,
  internetGateway: (internetGatewayId: string, tab?: InternetGatewayDetailTab) =>
    withQuery(child(INTERNET_GATEWAYS_PATH, internetGatewayId), {
      [VPC_SEARCH_PARAMS.tab]: tab,
    }),
  attachInternetGatewayPattern: `${INTERNET_GATEWAYS_PATH}/:internetGatewayId/attach`,
  attachInternetGateway: (internetGatewayId: string) =>
    `${child(INTERNET_GATEWAYS_PATH, internetGatewayId)}/attach`,
};

/** The routes of an area built from resourceRoutes (resource-routes.ts). */
export interface ResourcePaths {
  /** Name of the ID's route parameter. */
  idParam: string;
  list: string;
  createPattern: string;
  /** The create form, with fields to preselect. */
  create: (query?: Record<string, string | undefined>) => string;
  detailsPattern: string;
  details: (id: string, tab?: string) => string;
  subpagePattern: (segment: string) => string;
  subpage: (id: string, segment: string) => string;
}

function resourcePaths(segment: string, idParam: string): ResourcePaths {
  const list = `${VPC_BASE_PATH}/${segment}`;
  const detailsPattern = `${list}/:${idParam}`;
  return {
    idParam,
    list,
    createPattern: `${list}/create`,
    create: (query = {}) => withQuery(`${list}/create`, query),
    detailsPattern,
    details: (id, tab) => withQuery(child(list, id), { [VPC_SEARCH_PARAMS.tab]: tab }),
    subpagePattern: (subpage) => `${detailsPattern}/${subpage}`,
    subpage: (id, subpage) => `${child(list, id)}/${subpage}`,
  };
}

export const egressOnlyGatewayPaths = resourcePaths(
  'egress-only-internet-gateways',
  'egressOnlyInternetGatewayId',
);
export const peeringConnectionPaths = resourcePaths('peering-connections', 'peeringConnectionId');
export const dhcpOptionSetPaths = resourcePaths('dhcp-option-sets', 'dhcpOptionsId');
export const prefixListPaths = resourcePaths('managed-prefix-lists', 'prefixListId');
/** Under Your VPCs, whose second tab lists them. */
export const encryptionControlPaths = resourcePaths(
  'vpcs/encryption-controls',
  'encryptionControlId',
);
export const natGatewayPaths = resourcePaths('nat-gateways', 'natGatewayId');
export const routeServerPaths = resourcePaths('route-servers', 'routeServerId');
export const networkAclPaths = resourcePaths('network-acls', 'networkAclId');
export const customerGatewayPaths = resourcePaths('customer-gateways', 'customerGatewayId');
export const virtualPrivateGatewayPaths = resourcePaths(
  'virtual-private-gateways',
  'virtualPrivateGatewayId',
);
export const vpnConnectionPaths = resourcePaths('vpn-connections', 'vpnConnectionId');
export const clientVpnEndpointPaths = resourcePaths('client-vpn-endpoints', 'clientVpnEndpointId');
export const transitGatewayPaths = resourcePaths('transit-gateways', 'transitGatewayId');
export const transitGatewayAttachmentPaths = resourcePaths(
  'transit-gateway-attachments',
  'transitGatewayAttachmentId',
);
export const transitGatewayRouteTablePaths = resourcePaths(
  'transit-gateway-route-tables',
  'transitGatewayRouteTableId',
);
export const trafficMirrorSessionPaths = resourcePaths(
  'traffic-mirror-sessions',
  'trafficMirrorSessionId',
);
export const trafficMirrorTargetPaths = resourcePaths(
  'traffic-mirror-targets',
  'trafficMirrorTargetId',
);
export const trafficMirrorFilterPaths = resourcePaths(
  'traffic-mirror-filters',
  'trafficMirrorFilterId',
);
export const endpointPaths = resourcePaths('endpoints', 'endpointId');
export const endpointServicePaths = resourcePaths('endpoint-services', 'serviceId');
