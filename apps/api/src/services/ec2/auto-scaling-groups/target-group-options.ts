import type { TargetGroup } from '@aws-sdk/client-elastic-load-balancing-v2';

/** The resource part of a load balancer ARN starts with its type: app/, net/ or gwy/. */
const LOAD_BALANCER_TYPES: Readonly<Record<string, string>> = {
  app: 'application',
  net: 'network',
  gwy: 'gateway',
};

export interface TargetGroupLoadBalancer {
  loadBalancerArn: string;
  loadBalancerName: string | null;
  /** application, network or gateway */
  type: string | null;
}

export interface TargetGroupOption {
  targetGroupArn: string;
  targetGroupName: string | null;
  protocol: string | null;
  port: number | null;
  targetType: string | null;
  vpcId: string | null;
  loadBalancers: TargetGroupLoadBalancer[];
}

/** app/<name>/<id> of arn:...:loadbalancer/app/<name>/<id>. */
function loadBalancerResource(loadBalancerArn: string): string | null {
  return loadBalancerArn.split(':loadbalancer/')[1] ?? null;
}

export function toTargetGroupLoadBalancer(loadBalancerArn: string): TargetGroupLoadBalancer {
  const [typeCode, name] = (loadBalancerResource(loadBalancerArn) ?? '').split('/');
  return {
    loadBalancerArn,
    loadBalancerName: name ?? null,
    type: (typeCode && LOAD_BALANCER_TYPES[typeCode]) ?? null,
  };
}

export function toTargetGroupOption(targetGroup: TargetGroup): TargetGroupOption {
  return {
    targetGroupArn: targetGroup.TargetGroupArn ?? '',
    targetGroupName: targetGroup.TargetGroupName ?? null,
    protocol: targetGroup.Protocol ?? null,
    port: targetGroup.Port ?? null,
    targetType: targetGroup.TargetType ?? null,
    vpcId: targetGroup.VpcId ?? null,
    loadBalancers: (targetGroup.LoadBalancerArns ?? []).map(toTargetGroupLoadBalancer),
  };
}

/**
 * The ResourceLabel of ALBRequestCountPerTarget:
 * app/<load balancer name>/<id>/targetgroup/<target group name>/<id>.
 */
export function albResourceLabel(loadBalancerArn: string, targetGroupArn: string): string | null {
  const loadBalancer = loadBalancerResource(loadBalancerArn);
  const targetGroup = targetGroupArn.split(':').at(-1);
  return loadBalancer && targetGroup?.startsWith('targetgroup/')
    ? `${loadBalancer}/${targetGroup}`
    : null;
}
