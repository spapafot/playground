import type {
  InternetGatewayOption,
  ResourceMapOtherResources,
  VpcDetail,
  VpcIpv4CidrBlock,
  VpcIpv6CidrBlock,
  VpcResourceMap,
  VpcSummary,
} from './vpcs-types';

export const VPCS_API = '/api/vpc/vpcs';
export const INTERNET_GATEWAYS_API = '/api/vpc/internet-gateways';
export const VPC_ID = 'vpc-0aaa';
export const DEFAULT_VPC_ID = 'vpc-0def';

export function vpcApi(vpcId: string, suffix = ''): string {
  return `${VPCS_API}/${vpcId}${suffix}`;
}

export function ipv4Block(
  cidrBlock: string,
  overrides: Partial<VpcIpv4CidrBlock> = {},
): VpcIpv4CidrBlock {
  return {
    associationId: 'vpc-cidr-assoc-0aaa',
    cidrBlock,
    state: 'associated',
    isPrimary: true,
    ...overrides,
  };
}

export function ipv6Block(cidrBlock: string): VpcIpv6CidrBlock {
  return {
    associationId: 'vpc-cidr-assoc-0666',
    cidrBlock,
    state: 'associated',
    networkBorderGroup: 'us-east-1',
    pool: 'Amazon',
  };
}

export function createVpcSummary(overrides: Partial<VpcSummary> = {}): VpcSummary {
  return {
    vpcId: VPC_ID,
    name: 'lc-vpc-a-app',
    state: 'available',
    cidrBlock: '10.200.0.0/16',
    ipv4CidrBlocks: [ipv4Block('10.200.0.0/16')],
    ipv6CidrBlocks: [],
    dhcpOptionsId: 'dopt-0aaa',
    mainRouteTableId: 'rtb-0main',
    mainNetworkAclId: 'acl-0aaa',
    tenancy: 'default',
    isDefault: false,
    ownerId: '000000000000',
    blockPublicAccess: 'off',
    encryptionControl: null,
    tags: [{ key: 'Name', value: 'lc-vpc-a-app' }],
    ...overrides,
  };
}

export const defaultVpc = createVpcSummary({
  vpcId: DEFAULT_VPC_ID,
  name: null,
  cidrBlock: '172.31.0.0/16',
  ipv4CidrBlocks: [ipv4Block('172.31.0.0/16')],
  isDefault: true,
  tags: [],
});

export function createVpcDetail(overrides: Partial<VpcDetail> = {}): VpcDetail {
  return {
    ...createVpcSummary(),
    dnsResolution: true,
    dnsHostnames: false,
    networkAddressUsageMetrics: false,
    ...overrides,
  };
}

export function createResourceMap(overrides: Partial<VpcResourceMap> = {}): VpcResourceMap {
  return {
    vpcId: VPC_ID,
    subnets: [
      {
        subnetId: 'subnet-0pub',
        name: 'lc-vpc-a-public',
        availabilityZone: 'us-east-1a',
        availabilityZoneId: 'use1-az1',
        cidrBlock: '10.200.0.0/20',
        routeTableId: 'rtb-0pub',
        explicitRouteTable: true,
      },
    ],
    routeTables: [
      { routeTableId: 'rtb-0main', name: null, main: true, routeCount: 1, connectionIds: [] },
      {
        routeTableId: 'rtb-0pub',
        name: 'lc-vpc-a-rtb-public',
        main: false,
        routeCount: 2,
        connectionIds: ['igw-0aaa'],
      },
    ],
    connections: [
      {
        id: 'igw-0aaa',
        name: 'lc-vpc-a-igw',
        type: 'internet-gateway',
        state: 'attached',
        serviceName: null,
      },
      { id: 'nat-0aaa', name: null, type: 'nat-gateway', state: 'available', serviceName: null },
    ],
    otherResources: createOtherResources({ securityGroups: 2 }),
    deletionBlockers: [],
    ...overrides,
  };
}

export function createOtherResources(
  overrides: Partial<ResourceMapOtherResources> = {},
): ResourceMapOtherResources {
  return {
    securityGroups: 0,
    networkAcls: 0,
    encryptionControls: 0,
    instanceConnectEndpoints: 0,
    flowLogs: 0,
    ...overrides,
  };
}

export function createInternetGateway(
  overrides: Partial<InternetGatewayOption> = {},
): InternetGatewayOption {
  return {
    internetGatewayId: 'igw-0free',
    name: 'lc-vpc-a-spare',
    state: 'detached',
    vpcId: null,
    ownerId: '000000000000',
    tags: [],
    ...overrides,
  };
}
