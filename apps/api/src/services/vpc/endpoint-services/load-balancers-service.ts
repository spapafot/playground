import {
  type ElasticLoadBalancingV2Client,
  type LoadBalancer,
  paginateDescribeLoadBalancers,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { invalidInputError, notFoundError, VpcRequestError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';

const DUALSTACK = 'dualstack';
const IPV6 = 'ipv6';

/** The two kinds of load balancers an endpoint service can stand on. */
export type LoadBalancerType = 'network' | 'gateway';

export interface ServiceLoadBalancer {
  loadBalancerArn: string;
  name: string | null;
  type: LoadBalancerType;
  state: string | null;
  vpcId: string | null;
  ipAddressType: string | null;
  availabilityZones: string[];
  /** The endpoint service that uses it, or null. AWS allows one. */
  endpointServiceId: string | null;
}

/** An endpoint service and what it stands on, as far as the checks here need it. */
export interface LoadBalancerUse {
  serviceId: string;
  loadBalancerArns: readonly string[];
}

function isServiceType(type: string | undefined): type is LoadBalancerType {
  return type === 'network' || type === 'gateway';
}

function toServiceLoadBalancer(
  loadBalancer: LoadBalancer,
  uses: readonly LoadBalancerUse[],
): ServiceLoadBalancer[] {
  const { LoadBalancerArn: arn = '', Type: type } = loadBalancer;
  if (!isServiceType(type)) return [];
  return [
    {
      loadBalancerArn: arn,
      name: loadBalancer.LoadBalancerName ?? null,
      type,
      state: loadBalancer.State?.Code ?? null,
      vpcId: loadBalancer.VpcId ?? null,
      ipAddressType: loadBalancer.IpAddressType ?? null,
      availabilityZones: (loadBalancer.AvailabilityZones ?? [])
        .flatMap((zone) => zone.ZoneName ?? [])
        .sort(),
      endpointServiceId: uses.find((use) => use.loadBalancerArns.includes(arn))?.serviceId ?? null,
    },
  ];
}

/** Every Network and Gateway Load Balancer, with the endpoint service that uses it. */
export async function listServiceLoadBalancers(
  client: ElasticLoadBalancingV2Client,
  uses: readonly LoadBalancerUse[],
): Promise<ServiceLoadBalancer[]> {
  const loadBalancers = await collect(
    paginateDescribeLoadBalancers({ client }, {}),
    (page) => page.LoadBalancers,
  );
  return loadBalancers.flatMap((loadBalancer) => toServiceLoadBalancer(loadBalancer, uses));
}

interface LoadBalancerChoice {
  loadBalancerArns: readonly string[];
  supportedIpAddressTypes: readonly string[];
  /** The service that is changed; null for a new one. */
  serviceId: string | null;
  /** What the service has already. A load balancer of these can be deleted by now. */
  currentArns: readonly string[];
}

/** EC2 on AWS refuses these choices; the emulator stores them. Returns the common type. */
export function checkLoadBalancers(
  available: readonly ServiceLoadBalancer[],
  { loadBalancerArns, supportedIpAddressTypes, serviceId, currentArns }: LoadBalancerChoice,
): LoadBalancerType | null {
  const chosen = loadBalancerArns.flatMap((arn) => {
    const loadBalancer = available.find((candidate) => candidate.loadBalancerArn === arn);
    if (loadBalancer) return [loadBalancer];
    if (currentArns.includes(arn)) return [];
    throw notFoundError('LoadBalancerNotFound', 'Network or Gateway Load Balancer', arn);
  });
  const taken = chosen.find(
    ({ endpointServiceId }) => endpointServiceId !== null && endpointServiceId !== serviceId,
  );
  if (taken) {
    throw new VpcRequestError(
      'LoadBalancerInUse',
      `The load balancer '${taken.name}' is used by the endpoint service '${taken.endpointServiceId}'.`,
    );
  }
  const types = new Set(chosen.map((loadBalancer) => loadBalancer.type));
  if (types.size > 1) {
    throw invalidInputError(
      'An endpoint service uses either Network Load Balancers or Gateway Load Balancers.',
    );
  }
  if (
    supportedIpAddressTypes.includes(IPV6) &&
    chosen.some((loadBalancer) => loadBalancer.ipAddressType !== DUALSTACK)
  ) {
    throw invalidInputError('IPv6 needs load balancers with the IP address type dualstack.');
  }
  return chosen[0]?.type ?? null;
}
