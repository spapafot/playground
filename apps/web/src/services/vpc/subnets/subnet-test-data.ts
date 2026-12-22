import type { AvailabilityZoneSummary, VpcSummary } from '../../ec2/shared/ec2-shared-types';
import { createVpcDetail, defaultVpc, ipv4Block } from '../vpcs/vpc-test-data';
import type { SubnetSummary } from './subnet-types';

export const SUBNETS_API = '/api/vpc/subnets';
export const SUBNET_ID = 'subnet-0app';
export const DEFAULT_SUBNET_ID = 'subnet-0default';
export const VPC_ID = 'vpc-0app';

export function createSubnet(overrides: Partial<SubnetSummary> = {}): SubnetSummary {
  return {
    subnetId: SUBNET_ID,
    name: 'app-a',
    state: 'available',
    vpcId: VPC_ID,
    vpcName: 'app-vpc',
    cidrBlock: '10.0.1.0/24',
    ipv6CidrBlock: null,
    ipv6CidrAssociationId: null,
    availableIpAddressCount: 251,
    availabilityZone: 'us-east-1a',
    availabilityZoneId: 'use1-az1',
    networkBorderGroup: 'us-east-1',
    routeTableId: 'rtb-0public',
    routeTableName: 'public',
    routeTableExplicit: true,
    internetAccess: true,
    networkAclId: 'acl-0app',
    defaultForAz: false,
    mapPublicIpOnLaunch: false,
    assignIpv6AddressOnCreation: false,
    ipv6Native: false,
    enableDns64: false,
    hostnameType: 'ip-name',
    enableResourceNameDnsARecord: false,
    enableResourceNameDnsAAAARecord: false,
    subnetArn: `arn:aws:ec2:us-east-1:000000000000:subnet/${SUBNET_ID}`,
    ownerId: '000000000000',
    blockPublicAccess: 'off',
    tags: [{ key: 'Name', value: 'app-a' }],
    ...overrides,
  };
}

export const DEFAULT_SUBNET = createSubnet({
  subnetId: DEFAULT_SUBNET_ID,
  name: null,
  vpcId: 'vpc-0default',
  vpcName: null,
  cidrBlock: '172.31.0.0/20',
  defaultForAz: true,
  mapPublicIpOnLaunch: true,
  routeTableId: 'rtb-0main',
  routeTableName: null,
  routeTableExplicit: false,
  internetAccess: false,
  tags: [],
});

export const VPCS: VpcSummary[] = [
  {
    vpcId: 'vpc-0default',
    name: null,
    cidrBlock: '172.31.0.0/16',
    isDefault: true,
    state: 'available',
  },
  {
    vpcId: VPC_ID,
    name: 'app-vpc',
    cidrBlock: '10.0.0.0/16',
    isDefault: false,
    state: 'available',
  },
];

export const ZONES: AvailabilityZoneSummary[] = ['a', 'b', 'c'].map((letter, index) => ({
  zoneName: `us-east-1${letter}`,
  zoneId: `use1-az${index + 1}`,
  zoneType: 'availability-zone',
  state: 'available',
  regionName: 'us-east-1',
}));

export const NETWORK_MOCKS = {
  '/api/ec2/network/vpcs': { body: { vpcs: VPCS } },
  [`/api/vpc/vpcs/${VPC_ID}`]: {
    body: {
      vpc: createVpcDetail({
        vpcId: VPC_ID,
        cidrBlock: '10.0.0.0/16',
        ipv4CidrBlocks: [ipv4Block('10.0.0.0/16')],
      }),
    },
  },
  '/api/vpc/vpcs/vpc-0default': {
    body: { vpc: createVpcDetail({ ...defaultVpc, vpcId: 'vpc-0default' }) },
  },
  '/api/ec2/network/availability-zones': { body: { availabilityZones: ZONES } },
};
