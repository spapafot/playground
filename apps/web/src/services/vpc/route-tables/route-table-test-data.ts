import type { RouteSummary, RouteTableDetail, RouteTargets } from './route-table-types';

export const ROUTE_TABLES_API = '/api/vpc/route-tables';
export const MAIN_ID = 'rtb-0main';
export const TABLE_ID = 'rtb-0public';
export const VPC_ID = 'vpc-0app';

export function route(overrides: Partial<RouteSummary> = {}): RouteSummary {
  return {
    destination: '10.0.0.0/16',
    destinationType: 'ipv4',
    targetId: 'local',
    targetType: 'local',
    state: 'active',
    origin: 'CreateRouteTable',
    propagated: false,
    ...overrides,
  };
}

export const IGW_ROUTE = route({
  destination: '0.0.0.0/0',
  targetId: 'igw-0a',
  targetType: 'internet-gateway',
  origin: 'CreateRoute',
});

export const IPV6_ROUTE = route({
  destination: '::/0',
  destinationType: 'ipv6',
  targetId: 'eni-0a',
  targetType: 'network-interface',
  state: 'blackhole',
  origin: 'CreateRoute',
});

export const ENDPOINT_ROUTE = route({
  destination: 'pl-63a5400a',
  destinationType: 'prefix-list',
  targetId: 'vpce-0s3',
  targetType: 'gateway-endpoint',
  origin: 'CreateRoute',
});

export function routeTable(overrides: Partial<RouteTableDetail> = {}): RouteTableDetail {
  return {
    routeTableId: TABLE_ID,
    name: 'public',
    vpcId: VPC_ID,
    vpcName: 'app-vpc',
    main: false,
    mainAssociationId: null,
    subnetAssociations: [{ subnetId: 'subnet-0a', associationId: 'rtbassoc-0a' }],
    edgeAssociations: [],
    propagatingGatewayIds: [],
    routes: [route(), IGW_ROUTE],
    ownerId: '000000000000',
    tags: [{ key: 'Name', value: 'public' }],
    explicitSubnets: [{ subnetId: 'subnet-0a', name: 'app-a', cidrBlock: '10.0.1.0/24' }],
    implicitSubnets: [],
    ...overrides,
  };
}

export const MAIN_TABLE: RouteTableDetail = routeTable({
  routeTableId: MAIN_ID,
  name: null,
  main: true,
  mainAssociationId: 'rtbassoc-0main',
  subnetAssociations: [],
  routes: [route()],
  tags: [],
  explicitSubnets: [],
  implicitSubnets: [{ subnetId: 'subnet-0b', name: null, cidrBlock: '10.0.2.0/24' }],
});

export const TARGETS: RouteTargets = {
  'egress-only-internet-gateway': [{ id: 'eigw-0a', name: null, state: 'attached' }],
  'gateway-load-balancer-endpoint': [],
  instance: [{ id: 'i-0a', name: 'web', state: 'running' }],
  'internet-gateway': [{ id: 'igw-0a', name: 'app-igw', state: 'attached' }],
  'nat-gateway': [{ id: 'nat-0a', name: null, state: 'available' }],
  'network-interface': [{ id: 'eni-0a', name: 'db', state: 'available' }],
  'peering-connection': [{ id: 'pcx-0a', name: 'app-to-data', state: 'active' }],
  'transit-gateway': [],
  'virtual-private-gateway': [{ id: 'vgw-0a', name: 'office', state: 'attached' }],
};
