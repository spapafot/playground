import type {
  EndpointConnection,
  EndpointServiceSummary,
  ServiceLoadBalancer,
} from './endpoint-services-api';

export const SERVICES_API = '/api/vpc/endpoint-services';
export const SERVICE_ID = 'vpce-svc-0aaa';
export const SERVICE_NAME = `com.amazonaws.vpce.us-east-1.${SERVICE_ID}`;
export const ENDPOINT_ID = 'vpce-0aaa';

const ARN_PREFIX = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer';
export const NLB_ARN = `${ARN_PREFIX}/net/orders/1`;
export const FREE_NLB_ARN = `${ARN_PREFIX}/net/spare/2`;
export const GWLB_ARN = `${ARN_PREFIX}/gwy/firewall/3`;

export function endpointService(
  overrides: Partial<EndpointServiceSummary> = {},
): EndpointServiceSummary {
  return {
    serviceId: SERVICE_ID,
    name: 'orders',
    serviceName: SERVICE_NAME,
    serviceType: 'Interface',
    state: 'Available',
    availabilityZones: ['us-east-1a', 'us-east-1b'],
    acceptanceRequired: true,
    loadBalancerArns: [NLB_ARN],
    supportedIpAddressTypes: ['ipv4'],
    privateDnsName: null,
    privateDnsVerification: null,
    tags: [{ key: 'Name', value: 'orders' }],
    ...overrides,
  };
}

export function loadBalancer(overrides: Partial<ServiceLoadBalancer> = {}): ServiceLoadBalancer {
  return {
    loadBalancerArn: NLB_ARN,
    name: 'orders',
    type: 'network',
    state: 'active',
    vpcId: 'vpc-0app',
    ipAddressType: 'ipv4',
    availabilityZones: ['us-east-1a'],
    endpointServiceId: SERVICE_ID,
    ...overrides,
  };
}

/** The one of the service, a free one and a Gateway Load Balancer. */
export const LOAD_BALANCERS: ServiceLoadBalancer[] = [
  loadBalancer(),
  loadBalancer({
    loadBalancerArn: FREE_NLB_ARN,
    name: 'spare',
    availabilityZones: ['us-east-1b', 'us-east-1a'],
    endpointServiceId: null,
  }),
  loadBalancer({
    loadBalancerArn: GWLB_ARN,
    name: 'firewall',
    type: 'gateway',
    endpointServiceId: null,
  }),
];

export function connection(overrides: Partial<EndpointConnection> = {}): EndpointConnection {
  return {
    endpointId: ENDPOINT_ID,
    ownerId: '000000000000',
    state: 'pendingAcceptance',
    ipAddressType: 'ipv4',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}
