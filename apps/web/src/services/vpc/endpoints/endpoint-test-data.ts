import { routeTable, TABLE_ID } from '../route-tables/route-table-test-data';
import { createSubnet, NETWORK_MOCKS, SUBNET_ID, VPC_ID } from '../subnets/subnet-test-data';
import { createVpcDetail } from '../vpcs/vpc-test-data';
import type { EndpointService, EndpointSummary } from './endpoints-api';

export const ENDPOINTS_API = '/api/vpc/endpoints';
export const SERVICES_API = `${ENDPOINTS_API}/services`;
export const ENDPOINT_ID = 'vpce-0aaa';
export const INSTANCE_CONNECT_ID = 'eice-0aaa';
export const S3 = 'com.amazonaws.us-east-1.s3';
export const SQS = 'com.amazonaws.us-east-1.sqs';

export const FULL_ACCESS_POLICY =
  '{"Statement":[{"Action":"*","Effect":"Allow","Principal":"*","Resource":"*"}]}';

/** An interface endpoint for SQS in one subnet. */
export function createEndpoint(overrides: Partial<EndpointSummary> = {}): EndpointSummary {
  return {
    endpointId: ENDPOINT_ID,
    name: 'queues',
    endpointType: 'Interface',
    state: 'available',
    stateMessage: null,
    serviceName: SQS,
    vpcId: VPC_ID,
    subnetIds: [SUBNET_ID],
    routeTableIds: [],
    securityGroupIds: ['sg-0web'],
    networkInterfaceIds: ['eni-0sqs'],
    ipAddressType: 'ipv4',
    privateDnsEnabled: true,
    dnsNames: ['vpce-0aaa-abc.sqs.us-east-1.vpce.amazonaws.com'],
    policyDocument: FULL_ACCESS_POLICY,
    preserveClientIp: null,
    createdAt: '2026-12-22T10:00:00.000Z',
    tags: [{ key: 'Name', value: 'queues' }],
    ...overrides,
  };
}

export function createGatewayEndpoint(overrides: Partial<EndpointSummary> = {}): EndpointSummary {
  return createEndpoint({
    endpointType: 'Gateway',
    name: 'objects',
    serviceName: S3,
    subnetIds: [],
    securityGroupIds: [],
    networkInterfaceIds: [],
    routeTableIds: [TABLE_ID],
    privateDnsEnabled: false,
    dnsNames: [],
    ...overrides,
  });
}

export function createInstanceConnectEndpoint(
  overrides: Partial<EndpointSummary> = {},
): EndpointSummary {
  return createEndpoint({
    endpointId: INSTANCE_CONNECT_ID,
    name: 'ssh',
    endpointType: 'InstanceConnect',
    state: 'create-complete',
    serviceName: null,
    networkInterfaceIds: [],
    privateDnsEnabled: false,
    dnsNames: [],
    policyDocument: null,
    preserveClientIp: false,
    ...overrides,
  });
}

export function createService(overrides: Partial<EndpointService> = {}): EndpointService {
  return {
    serviceName: SQS,
    serviceType: 'Interface',
    owner: 'amazon',
    hasPrivateDnsName: true,
    supportsPolicy: true,
    supportsIpv6: true,
    availabilityZones: ['us-east-1a', 'us-east-1b'],
    ...overrides,
  };
}

export const GATEWAY_SERVICE = createService({
  serviceName: S3,
  serviceType: 'Gateway',
  hasPrivateDnsName: false,
  supportsIpv6: false,
});

const SECURITY_GROUPS = [
  { groupId: 'sg-0web', groupName: 'web', description: 'Web servers', vpcId: VPC_ID },
  { groupId: 'sg-0db', groupName: 'db', description: 'Databases', vpcId: VPC_ID },
];

export const SECOND_SUBNET_ID = 'subnet-0two';
export const OTHER_ZONE_SUBNET_ID = 'subnet-0other';

/** Two subnets in zone a and one each in zones b and c. */
export const SUBNETS = [
  createSubnet(),
  createSubnet({ subnetId: SECOND_SUBNET_ID, name: null, cidrBlock: '10.0.2.0/24' }),
  createSubnet({
    subnetId: OTHER_ZONE_SUBNET_ID,
    name: null,
    cidrBlock: '10.0.3.0/24',
    availabilityZone: 'us-east-1b',
    availabilityZoneId: 'use1-az2',
  }),
  createSubnet({
    subnetId: 'subnet-0far',
    name: null,
    cidrBlock: '10.0.4.0/24',
    availabilityZone: 'us-east-1c',
    availabilityZoneId: 'use1-az3',
  }),
];

/** What the forms and the tabs read about the VPC of the endpoints. */
export const LOOKUP_MOCKS = {
  ...NETWORK_MOCKS,
  [`/api/vpc/vpcs/${VPC_ID}`]: {
    body: { vpc: createVpcDetail({ vpcId: VPC_ID, dnsResolution: true, dnsHostnames: true }) },
  },
  [SERVICES_API]: { body: { services: [createService(), GATEWAY_SERVICE] } },
  [`/api/vpc/subnets?vpcId=${VPC_ID}`]: { body: { subnets: SUBNETS } },
  [`/api/ec2/network/subnets?vpcId=${VPC_ID}`]: { body: { subnets: SUBNETS } },
  [`/api/vpc/route-tables?vpcId=${VPC_ID}`]: {
    body: { routeTables: [routeTable(), routeTable({ routeTableId: 'rtb-0data', name: 'data' })] },
  },
  '/api/vpc/route-tables': { body: { routeTables: [] } },
  '/api/ec2/network/security-groups': { body: { securityGroups: [] } },
  [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: {
    body: { securityGroups: SECURITY_GROUPS },
  },
  '/api/ec2/network-interfaces': {
    body: {
      networkInterfaces: [
        {
          networkInterfaceId: 'eni-0sqs',
          subnetId: SUBNET_ID,
          privateIpAddress: '10.0.1.20',
          ipv6Addresses: [],
          groups: [],
          tags: [],
        },
      ],
    },
  },
};
