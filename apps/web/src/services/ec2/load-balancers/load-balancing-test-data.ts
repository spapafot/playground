import type { TargetGroupSummary } from '../target-groups/target-group-types';
import type {
  ClassicLoadBalancerDetail,
  InstanceOption,
  LoadBalancerSummary,
} from './load-balancer-types';

export const VPC_ID = 'vpc-00000000000000001';
export const SUBNET_A = 'subnet-00000000000000007';
export const SUBNET_B = 'subnet-00000000000000009';
export const GROUP_ID = 'sg-0000000000000000d';
export const INSTANCE_ID = 'i-00000000000000023';
export const ALB_ARN =
  'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/app/web/91ed53c2';
export const TG_ARN =
  'arn:aws:elasticloadbalancing:us-east-1:000000000000:targetgroup/web-tg/c11b0633';
const CREATED_TIME = '2026-11-15T12:26:39.251Z';

export const loadBalancingUrls = {
  loadBalancers: '/api/ec2/load-balancers',
  classicCreate: '/api/ec2/load-balancers/classic',
  instances: '/api/ec2/load-balancers/instances',
  elbv2: (name: string, suffix = '') => `/api/ec2/load-balancers/elbv2/${name}${suffix}`,
  classic: (name: string, suffix = '') => `/api/ec2/load-balancers/classic/${name}${suffix}`,
  targetGroups: '/api/ec2/target-groups',
  targetGroup: (name: string, suffix = '') => `/api/ec2/target-groups/${name}${suffix}`,
  trustStores: '/api/ec2/trust-stores',
  trustStore: (name: string, suffix = '') => `/api/ec2/trust-stores/${name}${suffix}`,
};

/** The default VPC with a subnet in us-east-1a and us-east-1b and the default security group. */
export const networkLookups = {
  '/api/ec2/network/vpcs': {
    body: {
      vpcs: [
        {
          vpcId: VPC_ID,
          name: null,
          cidrBlock: '172.31.0.0/16',
          isDefault: true,
          state: 'available',
        },
      ],
    },
  },
  [`/api/ec2/network/subnets?vpcId=${VPC_ID}`]: {
    body: {
      subnets: [SUBNET_A, SUBNET_B].map((subnetId, index) => ({
        subnetId,
        name: null,
        vpcId: VPC_ID,
        availabilityZone: index === 0 ? 'us-east-1a' : 'us-east-1b',
        availabilityZoneId: index === 0 ? 'use1-az1' : 'use1-az2',
        cidrBlock: `172.31.${index * 16}.0/20`,
        availableIpAddressCount: 4091,
        defaultForAz: true,
        mapPublicIpOnLaunch: true,
        state: 'available',
      })),
    },
  },
  '/api/ec2/network/availability-zones': {
    body: {
      availabilityZones: [
        {
          zoneName: 'us-east-1a',
          zoneId: 'use1-az1',
          zoneType: 'availability-zone',
          state: 'available',
          regionName: 'us-east-1',
        },
        {
          zoneName: 'us-east-1b',
          zoneId: 'use1-az2',
          zoneType: 'availability-zone',
          state: 'available',
          regionName: 'us-east-1',
        },
      ],
    },
  },
  [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: {
    body: {
      securityGroups: [
        {
          groupId: GROUP_ID,
          groupName: 'default',
          description: 'default VPC security group',
          vpcId: VPC_ID,
        },
      ],
    },
  },
};

export function createLoadBalancer(
  overrides: Partial<LoadBalancerSummary> = {},
): LoadBalancerSummary {
  return {
    name: 'web',
    arn: ALB_ARN,
    type: 'application',
    state: 'active',
    stateReason: null,
    scheme: 'internet-facing',
    ipAddressType: 'ipv4',
    vpcId: VPC_ID,
    availabilityZones: [
      { zoneName: 'us-east-1a', subnetId: SUBNET_A },
      { zoneName: 'us-east-1b', subnetId: SUBNET_B },
    ],
    securityGroups: [GROUP_ID],
    dnsName: '127.0.0.1:41139',
    hostedZoneId: 'Z35SXDOTRQ7X7K',
    createdTime: CREATED_TIME,
    ...overrides,
  };
}

export function createClassicLoadBalancer(
  overrides: Partial<ClassicLoadBalancerDetail> = {},
): ClassicLoadBalancerDetail {
  return {
    ...createLoadBalancer({
      name: 'old',
      arn: null,
      type: 'classic',
      state: null,
      ipAddressType: null,
      dnsName: '127.0.0.1:35649',
    }),
    listeners: [{ protocol: 'HTTP', port: 80, instanceProtocol: 'HTTP', instancePort: 80 }],
    healthCheck: {
      target: 'HTTP:80/index.html',
      interval: 5,
      timeout: 2,
      unhealthyThreshold: 2,
      healthyThreshold: 10,
    },
    instanceIds: [INSTANCE_ID],
    ...overrides,
  };
}

export function createTargetGroup(overrides: Partial<TargetGroupSummary> = {}): TargetGroupSummary {
  return {
    name: 'web-tg',
    arn: TG_ARN,
    targetType: 'instance',
    protocol: 'HTTP',
    port: 80,
    protocolVersion: 'HTTP1',
    ipAddressType: 'ipv4',
    vpcId: VPC_ID,
    loadBalancers: [],
    healthCheck: {
      enabled: true,
      protocol: 'HTTP',
      port: 'traffic-port',
      path: '/',
      healthyThreshold: 5,
      unhealthyThreshold: 2,
      timeout: 5,
      interval: 30,
      successCodes: '200',
    },
    ...overrides,
  };
}

export function createInstanceOption(overrides: Partial<InstanceOption> = {}): InstanceOption {
  return {
    instanceId: INSTANCE_ID,
    name: 'web-1',
    state: 'running',
    instanceType: 't3.micro',
    availabilityZone: 'us-east-1a',
    subnetId: SUBNET_A,
    vpcId: VPC_ID,
    privateIpAddress: '172.31.0.5',
    publicIpAddress: '54.0.0.5',
    securityGroups: [{ groupId: GROUP_ID, groupName: 'default' }],
    launchTime: CREATED_TIME,
    ...overrides,
  };
}
