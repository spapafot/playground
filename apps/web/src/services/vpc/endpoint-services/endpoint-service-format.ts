import type { EndpointServiceSummary, LoadBalancerType } from './endpoint-services-api';

const GATEWAY_SERVICE_TYPE = 'GatewayLoadBalancer';
const LOAD_BALANCER_ARN_NAME_INDEX = 2;

/** The load balancers a service stands on. It keeps their type for its lifetime. */
export function loadBalancerTypeOf({
  serviceType,
}: Pick<EndpointServiceSummary, 'serviceType'>): LoadBalancerType {
  return serviceType === GATEWAY_SERVICE_TYPE ? 'gateway' : 'network';
}

/** The name in "arn:aws:elasticloadbalancing:<region>:<account>:loadbalancer/net/<name>/<id>". */
export function loadBalancerNameOf(arn: string): string {
  return arn.split('/')[LOAD_BALANCER_ARN_NAME_INDEX] ?? arn;
}
