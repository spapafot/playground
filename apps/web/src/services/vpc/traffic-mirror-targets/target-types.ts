import type { MirrorTargetType } from './targets-api';

export const NETWORK_INTERFACE_TYPE: MirrorTargetType = 'network-interface';

export const TARGET_TYPES: ReadonlyArray<{ value: MirrorTargetType; label: string }> = [
  { value: 'network-interface', label: 'Network interface' },
  { value: 'network-load-balancer', label: 'Network Load Balancer' },
  { value: 'gateway-load-balancer-endpoint', label: 'Gateway Load Balancer endpoint' },
];

export function formatTargetType(targetType: string | null): string {
  return TARGET_TYPES.find(({ value }) => value === targetType)?.label ?? targetType ?? '-';
}

/** The name in "arn:...:loadbalancer/net/<name>/<id>". */
export function loadBalancerName(loadBalancerArn: string): string {
  return loadBalancerArn.split('/')[2] ?? loadBalancerArn;
}
