import type { LoadBalancer } from '@aws-sdk/client-ecs';
import { createLoadBalancersService } from '../../ec2/load-balancers/load-balancers-service.js';
import { createTargetGroupsService } from '../../ec2/target-groups/target-groups-service.js';
import type { OnFailure } from '../../shared/with-rollback.js';
import { conflict } from '../ecs-common.js';
import type { EcsContext } from '../ecs-context.js';
import type { LoadBalancingInput } from './load-balancing-schema.js';

/** Fargate tasks have their own network interface, so they register by IP address. */
const FARGATE_TARGET_TYPE = 'ip';
const LISTENER_PROTOCOLS = { application: 'HTTP', network: 'TCP' } as const;
/** The values ELB gives an HTTP health check on its own; the form only asks for the path. */
const HTTP_HEALTH_CHECK = {
  protocol: 'HTTP',
  port: 'traffic-port',
  healthyThreshold: 5,
  unhealthyThreshold: 2,
  timeout: 5,
  interval: 30,
  successCodes: '200',
};

export interface ServiceLoadBalancer {
  targetGroupArn: string;
  targetGroupName: string;
  containerName: string;
  containerPort: number | null;
}

/** The name is the second to last segment: arn:...:targetgroup/<name>/<id>. */
function targetGroupName(arn: string): string {
  return arn.split('/').at(-2) ?? arn;
}

export function toServiceLoadBalancers(
  loadBalancers: readonly LoadBalancer[] | undefined,
): ServiceLoadBalancer[] {
  return (loadBalancers ?? []).map((loadBalancer) => ({
    targetGroupArn: loadBalancer.targetGroupArn ?? '',
    targetGroupName: targetGroupName(loadBalancer.targetGroupArn ?? ''),
    containerName: loadBalancer.containerName ?? '',
    containerPort: loadBalancer.containerPort ?? null,
  }));
}

/**
 * Makes what the form asked for (target group, load balancer, listener, rule) and answers the
 * loadBalancers of CreateService. Every new resource registers its own undo step, because the
 * service can still be refused afterwards.
 */
export async function prepareLoadBalancing(
  context: EcsContext,
  input: LoadBalancingInput,
  onFailure: OnFailure,
): Promise<LoadBalancer[]> {
  const loadBalancers = createLoadBalancersService(context);
  const targetGroups = createTargetGroupsService(context);
  const protocol = LISTENER_PROTOCOLS[input.type];

  async function getTargetGroupArn(): Promise<string> {
    const { targetGroup } = input;
    if (targetGroup.kind === 'existing') {
      return (await targetGroups.getTargetGroup(targetGroup.name)).arn;
    }
    // A create with a taken name can answer the existing group, which an undo would then delete
    const existing = await targetGroups.listTargetGroups();
    if (existing.some((group) => group.name === targetGroup.name)) {
      throw conflict(
        'DuplicateTargetGroupNameException',
        `A target group named ${targetGroup.name} already exists.`,
      );
    }
    const created = await targetGroups.createTargetGroup({
      name: targetGroup.name,
      targetType: FARGATE_TARGET_TYPE,
      protocol,
      port: input.containerPort,
      vpcId: targetGroup.vpcId,
      healthCheck:
        input.type === 'application'
          ? { ...HTTP_HEALTH_CHECK, path: targetGroup.healthCheckPath ?? '/' }
          : undefined,
      tags: [],
      targets: [],
    });
    onFailure(() => targetGroups.deleteTargetGroup(targetGroup.name));
    return created.arn;
  }

  async function createLoadBalancerIfNew(): Promise<void> {
    const { loadBalancer } = input;
    if (loadBalancer.kind === 'existing') return;
    const existing = await loadBalancers.listLoadBalancers();
    if (existing.some((candidate) => candidate.name === loadBalancer.name)) {
      throw conflict(
        'DuplicateLoadBalancerNameException',
        `A load balancer named ${loadBalancer.name} already exists.`,
      );
    }
    await loadBalancers.createLoadBalancer({
      name: loadBalancer.name,
      type: input.type,
      scheme: 'internet-facing',
      ipAddressType: 'ipv4',
      subnetIds: loadBalancer.subnetIds,
      securityGroupIds: loadBalancer.securityGroupIds,
      // Added below, so a refused listener still removes the load balancer
      listeners: [],
      tags: [],
    });
    onFailure(() => loadBalancers.deleteLoadBalancer(loadBalancer.name));
  }

  /** A repeated create answers the existing listener, which an undo would then delete. */
  async function requireFreePort(port: number): Promise<void> {
    const listeners = await loadBalancers.listListeners(input.loadBalancer.name);
    if (listeners.some((listener) => listener.port === port)) {
      throw conflict(
        'DuplicateListenerException',
        `The load balancer ${input.loadBalancer.name} already has a listener on port ${port}.`,
      );
    }
  }

  async function connectListener(targetGroupArn: string): Promise<void> {
    const { listener, targetGroup } = input;
    const loadBalancerName = input.loadBalancer.name;
    if (listener.kind === 'new') {
      if (input.loadBalancer.kind === 'existing') await requireFreePort(listener.port);
      const created = await loadBalancers.addListener(loadBalancerName, {
        protocol,
        port: listener.port,
        targetGroupArn,
      });
      onFailure(() => loadBalancers.deleteListener(loadBalancerName, created.listenerId));
      return;
    }
    if (targetGroup.kind === 'new' && targetGroup.rule) {
      const rule = await loadBalancers.createRule(loadBalancerName, listener.listenerId, {
        priority: targetGroup.rule.priority,
        pathPatterns: [targetGroup.rule.pathPattern],
        targetGroupArn,
      });
      onFailure(() => loadBalancers.deleteRule(loadBalancerName, listener.listenerId, rule.ruleId));
    }
  }

  const targetGroupArn = await getTargetGroupArn();
  await createLoadBalancerIfNew();
  await connectListener(targetGroupArn);
  return [
    { targetGroupArn, containerName: input.containerName, containerPort: input.containerPort },
  ];
}
