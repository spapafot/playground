import type {
  EndpointServiceSettings,
  LoadBalancerType,
  ServiceIpAddressType,
  ServiceLoadBalancer,
} from './endpoint-services-api';

const DUALSTACK = 'dualstack';
const DOMAIN_NAME_PATTERN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

export const LOAD_BALANCERS_ERROR = 'Select at least one load balancer.';

/** The private DNS name as the forms hold it: a checkbox and its field. */
export interface PrivateDnsDraft {
  isEnabled: boolean;
  name: string;
}

export interface EndpointServiceDraft {
  loadBalancerType: LoadBalancerType;
  loadBalancerArns: readonly string[];
  isAcceptanceRequired: boolean;
  privateDns: PrivateDnsDraft;
  addressTypes: readonly ServiceIpAddressType[];
}

export const NEW_ENDPOINT_SERVICE: EndpointServiceDraft = {
  loadBalancerType: 'network',
  loadBalancerArns: [],
  isAcceptanceRequired: true,
  privateDns: { isEnabled: false, name: '' },
  addressTypes: ['ipv4'],
};

export function getPrivateDnsError({ isEnabled, name }: PrivateDnsDraft): string | undefined {
  if (!isEnabled || DOMAIN_NAME_PATTERN.test(name.trim())) return undefined;
  return 'Enter a domain name such as service.example.com.';
}

/** IPv6 endpoints reach the service only over load balancers that have IPv6 addresses. */
export function getAddressTypesError(
  addressTypes: readonly string[],
  loadBalancers: readonly ServiceLoadBalancer[],
): string | undefined {
  if (addressTypes.length === 0) return 'Select at least one IP address type.';
  const hasIpv4Only = loadBalancers.some(({ ipAddressType }) => ipAddressType !== DUALSTACK);
  return addressTypes.includes('ipv6') && hasIpv4Only
    ? 'IPv6 needs load balancers with the IP address type dualstack.'
    : undefined;
}

export function selectedLoadBalancers(
  all: readonly ServiceLoadBalancer[],
  arns: readonly string[],
): ServiceLoadBalancer[] {
  return all.filter((loadBalancer) => arns.includes(loadBalancer.loadBalancerArn));
}

/** The request of the create form, or null while a field is invalid. */
export function toEndpointServiceSettings(
  draft: EndpointServiceDraft,
  all: readonly ServiceLoadBalancer[],
): EndpointServiceSettings | null {
  // A Gateway Load Balancer service has no private DNS name, whatever was typed before
  const privateDns =
    draft.loadBalancerType === 'network' ? draft.privateDns : NEW_ENDPOINT_SERVICE.privateDns;
  const isInvalid =
    draft.loadBalancerArns.length === 0 ||
    getPrivateDnsError(privateDns) !== undefined ||
    getAddressTypesError(draft.addressTypes, selectedLoadBalancers(all, draft.loadBalancerArns)) !==
      undefined;
  if (isInvalid) return null;
  return {
    loadBalancerArns: [...draft.loadBalancerArns],
    acceptanceRequired: draft.isAcceptanceRequired,
    supportedIpAddressTypes: [...draft.addressTypes],
    ...(privateDns.isEnabled ? { privateDnsName: privateDns.name.trim() } : {}),
  };
}
