import {
  CreateTargetGroupCommand,
  DeleteTargetGroupCommand,
  DeregisterTargetsCommand,
  DescribeTargetGroupAttributesCommand,
  DescribeTargetGroupsCommand,
  DescribeTargetHealthCommand,
  type ElasticLoadBalancingV2Client,
  ModifyTargetGroupAttributesCommand,
  ModifyTargetGroupCommand,
  type ProtocolEnum,
  RegisterTargetsCommand,
  type TargetGroup,
  type TargetHealthDescription,
  paginateDescribeTargetGroups,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import type { MetricSeries, MetricWindow } from '../../shared/metric-data.js';
import type { Ec2Context } from '../ec2-context.js';
import type { Ec2Tag } from '../ec2-mappers.js';
import { getTargetGroupMetrics } from '../load-balancers/load-balancer-metrics.js';
import {
  assertNameIsFree,
  getElbv2Tags,
  type KeyValueAttribute,
  LoadBalancingRequestError,
  loadBalancerTypeFromArn,
  nameFromArn,
  setElbv2Tags,
  toElbv2Tags,
  toKeyValueAttributes,
  withPlainError,
} from '../load-balancers/load-balancing-helpers.js';
import { grantTargetInvoke, revokeTargetInvoke } from './lambda-targets.js';

const TARGET_GROUP_NAME = { label: 'target group', errorName: 'DuplicateTargetGroupName' };

export type TargetType = 'instance' | 'ip' | 'lambda' | 'alb';

export interface TargetGroupLoadBalancer {
  arn: string;
  name: string;
  /** application, network or gateway */
  type: string | null;
}

export interface TargetGroupHealthCheck {
  enabled: boolean;
  protocol: string | null;
  /** "traffic-port" or a port number as text. */
  port: string | null;
  path: string | null;
  healthyThreshold: number | null;
  unhealthyThreshold: number | null;
  timeout: number | null;
  interval: number | null;
  /** HTTP codes such as "200" or "200-299"; gRPC codes for gRPC groups. */
  successCodes: string | null;
}

export interface TargetGroupSummary {
  name: string;
  arn: string;
  targetType: string | null;
  /** null for Lambda target groups. */
  protocol: string | null;
  port: number | null;
  protocolVersion: string | null;
  ipAddressType: string | null;
  vpcId: string | null;
  /** The target optimizer's port, or null when the optimizer is off. */
  targetControlPort: number | null;
  loadBalancers: TargetGroupLoadBalancer[];
  healthCheck: TargetGroupHealthCheck;
}

export interface RegisteredTarget {
  /** An instance ID, IP address, Lambda function ARN or load balancer ARN. */
  id: string;
  port: number | null;
  availabilityZone: string | null;
  /** initial, healthy, unhealthy, unused, draining, unavailable */
  state: string | null;
  reason: string | null;
  description: string | null;
}

export interface TargetInput {
  id: string;
  port?: number;
}

export interface HealthCheckInput {
  /** Only Lambda target groups can turn their health checks off. */
  enabled?: boolean;
  /** Left out for Lambda target groups, as is the port. */
  protocol?: string;
  /** "traffic-port" or a port number as text. */
  port?: string;
  path?: string;
  healthyThreshold: number;
  unhealthyThreshold: number;
  timeout: number;
  interval: number;
  successCodes?: string;
}

export interface CreateTargetGroupInput {
  name: string;
  targetType: TargetType;
  protocol?: string;
  port?: number;
  protocolVersion?: string;
  ipAddressType?: 'ipv4' | 'ipv6';
  vpcId?: string;
  healthCheck?: HealthCheckInput;
  targetControlPort?: number;
  tags: Ec2Tag[];
  targets: TargetInput[];
}

export function toTargetGroupSummary(group: TargetGroup): TargetGroupSummary {
  return {
    name: group.TargetGroupName ?? '',
    arn: group.TargetGroupArn ?? '',
    targetType: group.TargetType ?? null,
    protocol: group.Protocol ?? null,
    port: group.Port ?? null,
    protocolVersion: group.ProtocolVersion ?? null,
    ipAddressType: group.IpAddressType ?? null,
    vpcId: group.VpcId ?? null,
    targetControlPort: group.TargetControlPort ?? null,
    loadBalancers: (group.LoadBalancerArns ?? []).map((arn) => ({
      arn,
      name: nameFromArn(arn),
      type: loadBalancerTypeFromArn(arn),
    })),
    healthCheck: {
      enabled: group.HealthCheckEnabled ?? false,
      protocol: group.HealthCheckProtocol ?? null,
      port: group.HealthCheckPort ?? null,
      path: group.HealthCheckPath ?? null,
      healthyThreshold: group.HealthyThresholdCount ?? null,
      unhealthyThreshold: group.UnhealthyThresholdCount ?? null,
      timeout: group.HealthCheckTimeoutSeconds ?? null,
      interval: group.HealthCheckIntervalSeconds ?? null,
      successCodes: group.Matcher?.HttpCode ?? group.Matcher?.GrpcCode ?? null,
    },
  };
}

export function toRegisteredTarget(description: TargetHealthDescription): RegisteredTarget {
  return {
    id: description.Target?.Id ?? '',
    port: description.Target?.Port ?? null,
    availabilityZone: description.Target?.AvailabilityZone ?? null,
    state: description.TargetHealth?.State ?? null,
    reason: description.TargetHealth?.Reason ?? null,
    description: description.TargetHealth?.Description ?? null,
  };
}

/** Seconds between the health checks of a group that names no interval of its own. */
function defaultInterval({ targetType, protocol }: CreateTargetGroupInput): number {
  if (targetType === 'lambda') return 35;
  return protocol === 'GENEVE' ? 10 : 30;
}

/**
 * The settings of a new group without an interval that is the default anyway. The result is the
 * same, but the emulator waits out a named interval between its checks (minutes until a target is
 * healthy), while it checks a group without one within seconds.
 */
function newHealthCheck(input: CreateTargetGroupInput): Partial<HealthCheckInput> {
  const { healthCheck } = input;
  if (!healthCheck) return {};
  return healthCheck.interval === defaultInterval(input)
    ? { ...healthCheck, interval: undefined }
    : healthCheck;
}

/** The ModifyTargetGroup / CreateTargetGroup health check fields of a form's settings. */
function healthCheckFields(healthCheck: Partial<HealthCheckInput>, protocolVersion?: string) {
  // Without a protocol it is a Lambda target group, which is checked with an HTTP-like event
  const isHttp = healthCheck.protocol !== 'TCP';
  const matcher = healthCheck.successCodes
    ? protocolVersion === 'GRPC'
      ? { GrpcCode: healthCheck.successCodes }
      : { HttpCode: healthCheck.successCodes }
    : undefined;
  return {
    HealthCheckEnabled: healthCheck.enabled,
    HealthCheckProtocol: healthCheck.protocol as ProtocolEnum | undefined,
    HealthCheckPort: healthCheck.port,
    HealthCheckPath: isHttp ? healthCheck.path : undefined,
    HealthyThresholdCount: healthCheck.healthyThreshold,
    UnhealthyThresholdCount: healthCheck.unhealthyThreshold,
    HealthCheckTimeoutSeconds: healthCheck.timeout,
    HealthCheckIntervalSeconds: healthCheck.interval,
    Matcher: isHttp ? matcher : undefined,
  };
}

function toSdkTargets(targets: readonly TargetInput[]) {
  return targets.map((target) => ({ Id: target.id, Port: target.port }));
}

export function createTargetGroupsService(
  clients: Pick<Ec2Context, 'elbv2' | 'lambda' | 'cloudWatch'>,
) {
  const getClient: () => ElasticLoadBalancingV2Client = clients.elbv2;

  async function findTargetGroup(name: string): Promise<TargetGroup> {
    const response = await getClient().send(new DescribeTargetGroupsCommand({ Names: [name] }));
    const group = response.TargetGroups?.[0];
    if (!group?.TargetGroupArn) {
      throw new LoadBalancingRequestError(
        'TargetGroupNotFound',
        `Target group '${name}' not found`,
      );
    }
    return group;
  }

  async function targetGroupArn(name: string): Promise<string> {
    return (await findTargetGroup(name)).TargetGroupArn ?? '';
  }

  async function listTargetGroups(): Promise<TargetGroupSummary[]> {
    const groups: TargetGroupSummary[] = [];
    for await (const page of paginateDescribeTargetGroups({ client: getClient() }, {})) {
      groups.push(...(page.TargetGroups ?? []).map(toTargetGroupSummary));
    }
    return groups.sort((left, right) => left.name.localeCompare(right.name));
  }

  async function getTargetGroup(name: string): Promise<TargetGroupSummary> {
    return toTargetGroupSummary(await findTargetGroup(name));
  }

  /** RegisterTargets, after the permission a function needs. A failure takes it back. */
  async function register(group: TargetGroup, targets: readonly TargetInput[]): Promise<void> {
    const groupArn = group.TargetGroupArn ?? '';
    const granted: string[] = [];
    try {
      if (group.TargetType === 'lambda') {
        for (const target of targets) {
          if (await grantTargetInvoke(clients.lambda(), target.id, groupArn))
            granted.push(target.id);
        }
      }
      await getClient().send(
        new RegisterTargetsCommand({ TargetGroupArn: groupArn, Targets: toSdkTargets(targets) }),
      );
    } catch (error) {
      await revokeInvoke(granted, groupArn);
      throw error;
    }
  }

  /**
   * Takes the permission of this target group off the functions it no longer has. It is a clean-up:
   * a failure, for example of a function that was deleted, is not what the user needs to read.
   */
  async function revokeInvoke(functionArns: readonly string[], groupArn: string): Promise<void> {
    await Promise.allSettled(
      functionArns.map((functionArn) =>
        revokeTargetInvoke(clients.lambda(), functionArn, groupArn),
      ),
    );
  }

  /**
   * CreateTargetGroup, then RegisterTargets for the targets of the wizard's step 2. When a target
   * is refused the new group is deleted again, so the form can be sent a second time.
   */
  async function createTargetGroup(input: CreateTargetGroupInput): Promise<TargetGroupSummary> {
    await assertNameIsFree(TARGET_GROUP_NAME, input.name, findTargetGroup);
    const isLambda = input.targetType === 'lambda';
    const response = await getClient().send(
      new CreateTargetGroupCommand({
        Name: input.name,
        TargetType: input.targetType,
        Protocol: isLambda ? undefined : (input.protocol as ProtocolEnum),
        Port: isLambda ? undefined : input.port,
        ProtocolVersion: input.protocolVersion,
        IpAddressType: input.ipAddressType,
        VpcId: isLambda ? undefined : input.vpcId,
        TargetControlPort: input.targetControlPort,
        ...healthCheckFields(newHealthCheck(input), input.protocolVersion),
        Tags: input.tags.length > 0 ? toElbv2Tags(input.tags) : undefined,
      }),
    );
    const group = response.TargetGroups?.[0] ?? {};
    if (input.targets.length > 0) {
      try {
        await register(group, input.targets);
      } catch (error) {
        await Promise.allSettled([
          getClient().send(new DeleteTargetGroupCommand({ TargetGroupArn: group.TargetGroupArn })),
        ]);
        throw error;
      }
    }
    return toTargetGroupSummary(group);
  }

  async function deleteTargetGroup(name: string): Promise<void> {
    const group = await findTargetGroup(name);
    const groupArn = group.TargetGroupArn ?? '';
    const functions = group.TargetType === 'lambda' ? await describeTargets(groupArn) : [];
    await withPlainError(
      'ResourceInUseException',
      () => `A listener or a rule forwards to ${name}. Change that listener or rule first.`,
      () => getClient().send(new DeleteTargetGroupCommand({ TargetGroupArn: groupArn })),
    );
    await revokeInvoke(
      functions.map((target) => target.id),
      groupArn,
    );
  }

  async function describeTargets(groupArn: string): Promise<RegisteredTarget[]> {
    const response = await getClient().send(
      new DescribeTargetHealthCommand({ TargetGroupArn: groupArn }),
    );
    return (response.TargetHealthDescriptions ?? []).map(toRegisteredTarget);
  }

  async function listTargets(name: string): Promise<RegisteredTarget[]> {
    return describeTargets(await targetGroupArn(name));
  }

  async function registerTargets(name: string, targets: TargetInput[]): Promise<void> {
    await register(await findTargetGroup(name), targets);
  }

  async function deregisterTargets(name: string, targets: TargetInput[]): Promise<void> {
    const group = await findTargetGroup(name);
    const groupArn = group.TargetGroupArn ?? '';
    await getClient().send(
      new DeregisterTargetsCommand({ TargetGroupArn: groupArn, Targets: toSdkTargets(targets) }),
    );
    if (group.TargetType === 'lambda') {
      await revokeInvoke(
        targets.map((target) => target.id),
        groupArn,
      );
    }
  }

  /** ModifyTargetGroup keeps what is left out, and checks the times against the current ones. */
  async function changeHealthCheck(
    name: string,
    changes: Partial<HealthCheckInput>,
  ): Promise<void> {
    const group = await findTargetGroup(name);
    await getClient().send(
      new ModifyTargetGroupCommand({
        TargetGroupArn: group.TargetGroupArn,
        ...healthCheckFields(changes, group.ProtocolVersion),
      }),
    );
  }

  async function getAttributes(name: string): Promise<KeyValueAttribute[]> {
    const response = await getClient().send(
      new DescribeTargetGroupAttributesCommand({ TargetGroupArn: await targetGroupArn(name) }),
    );
    return toKeyValueAttributes(response.Attributes);
  }

  async function setAttributes(name: string, attributes: KeyValueAttribute[]): Promise<void> {
    await getClient().send(
      new ModifyTargetGroupAttributesCommand({
        TargetGroupArn: await targetGroupArn(name),
        Attributes: attributes.map((attribute) => ({ Key: attribute.key, Value: attribute.value })),
      }),
    );
  }

  /** CloudWatch files them under the load balancer, so a group without one has none. */
  async function getMetrics(name: string, window: MetricWindow): Promise<MetricSeries[]> {
    const group = await findTargetGroup(name);
    const [loadBalancerArn] = group.LoadBalancerArns ?? [];
    if (!loadBalancerArn) return [];
    return getTargetGroupMetrics(clients.cloudWatch(), {
      loadBalancerArn,
      targetGroupArn: group.TargetGroupArn ?? '',
      window,
    });
  }

  async function getTags(name: string): Promise<Ec2Tag[]> {
    return getElbv2Tags(getClient(), await targetGroupArn(name));
  }

  async function setTags(name: string, tags: Ec2Tag[]): Promise<void> {
    await setElbv2Tags(getClient(), await targetGroupArn(name), tags);
  }

  return {
    listTargetGroups,
    getTargetGroup,
    createTargetGroup,
    deleteTargetGroup,
    listTargets,
    registerTargets,
    deregisterTargets,
    changeHealthCheck,
    getAttributes,
    setAttributes,
    getMetrics,
    getTags,
    setTags,
  };
}

export type TargetGroupsService = ReturnType<typeof createTargetGroupsService>;
