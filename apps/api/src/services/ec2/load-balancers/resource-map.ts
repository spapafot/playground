import {
  DescribeTargetHealthCommand,
  type ElasticLoadBalancingV2Client,
  paginateDescribeTargetGroups,
  type TargetGroup,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import type { RuleSummary } from './listener-actions.js';
import type { ListenerSummary } from './listeners-service.js';

export interface ResourceMapTarget {
  id: string;
  port: number | null;
  state: string | null;
  /** Why the target is not healthy. */
  description: string | null;
}

export interface ResourceMapTargetGroup {
  arn: string;
  name: string;
  targetType: string | null;
  protocol: string | null;
  port: number | null;
  targets: ResourceMapTarget[];
}

export interface ResourceMapListener extends ListenerSummary {
  /** The rules of an Application Load Balancer's listener, the default one last. */
  rules: RuleSummary[];
}

export interface ResourceMap {
  listeners: ResourceMapListener[];
  targetGroups: ResourceMapTargetGroup[];
}

/** The target groups any listener or rule of the load balancer forwards to. */
export async function listAttachedTargetGroups(
  client: ElasticLoadBalancingV2Client,
  loadBalancerArn: string,
): Promise<TargetGroup[]> {
  const groups: TargetGroup[] = [];
  for await (const page of paginateDescribeTargetGroups(
    { client },
    { LoadBalancerArn: loadBalancerArn },
  )) {
    groups.push(...(page.TargetGroups ?? []));
  }
  return groups;
}

export async function describeTargetGroupTargets(
  client: ElasticLoadBalancingV2Client,
  group: TargetGroup,
): Promise<ResourceMapTargetGroup> {
  const health = await client.send(
    new DescribeTargetHealthCommand({ TargetGroupArn: group.TargetGroupArn }),
  );
  return {
    arn: group.TargetGroupArn ?? '',
    name: group.TargetGroupName ?? '',
    targetType: group.TargetType ?? null,
    protocol: group.Protocol ?? null,
    port: group.Port ?? null,
    targets: (health.TargetHealthDescriptions ?? []).map((description) => ({
      id: description.Target?.Id ?? '',
      port: description.Target?.Port ?? null,
      state: description.TargetHealth?.State ?? null,
      description: description.TargetHealth?.Description ?? null,
    })),
  };
}
