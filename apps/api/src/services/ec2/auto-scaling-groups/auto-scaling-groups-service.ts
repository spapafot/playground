import {
  type Activity,
  type AutoScalingClient,
  type AutoScalingGroup,
  CreateAutoScalingGroupCommand,
  DeleteAutoScalingGroupCommand,
  DescribeAutoScalingGroupsCommand,
  DescribePoliciesCommand,
  type Instance as AutoScalingInstance,
  type LaunchTemplateSpecification,
  type MetricType,
  PutScalingPolicyCommand,
  type ScalingPolicy,
  type TagDescription,
  UpdateAutoScalingGroupCommand,
  paginateDescribeAutoScalingGroups,
  paginateDescribePolicies,
  paginateDescribeScalingActivities,
} from '@aws-sdk/client-auto-scaling';
import {
  type EC2Client,
  type Instance as Ec2Instance,
  type LaunchTemplate,
  type LaunchTemplateVersion,
  paginateDescribeInstances,
  paginateDescribeLaunchTemplateVersions,
  paginateDescribeLaunchTemplates,
} from '@aws-sdk/client-ec2';
import {
  DescribeTargetGroupsCommand,
  type ElasticLoadBalancingV2Client,
  type TargetGroup,
  paginateDescribeTargetGroups,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import type { Ec2Context } from '../ec2-context.js';
import { toIsoTime } from '../ec2-mappers.js';
import {
  createInstancesService,
  type InstancesServiceOptions,
} from '../instances/instances-service.js';

const HTTP_BAD_REQUEST = 400;
const TARGET_TRACKING_POLICY_TYPE = 'TargetTrackingScaling';
const SPOT_MARKET_TYPE = 'spot';
const TERMINATING_STATE_PREFIX = 'Terminating';
export const ALB_REQUEST_COUNT_METRIC = 'ALBRequestCountPerTarget';
/** The resource part of a load balancer ARN starts with its type: app/, net/ or gwy/. */
const LOAD_BALANCER_TYPES: Readonly<Record<string, string>> = {
  app: 'application',
  net: 'network',
  gwy: 'gateway',
};
const APPLICATION_LOAD_BALANCER_TYPE = 'application';

/**
 * An error shaped like an SDK service error, so toApiError maps it by name: a name ending in
 * NotFound becomes a 404, ValidationError stays a 400.
 */
export class AutoScalingRequestError extends Error {
  readonly $metadata = { httpStatusCode: HTTP_BAD_REQUEST };

  constructor(name: string, message: string) {
    super(message);
    this.name = name;
  }
}

export interface AutoScalingLaunchTemplateRef {
  launchTemplateId: string | null;
  launchTemplateName: string | null;
  /** As the group stores it: $Default, $Latest or a version number. */
  version: string | null;
}

export interface AutoScalingGroupInstance {
  instanceId: string;
  lifecycleState: string | null;
  healthStatus: string | null;
  availabilityZone: string | null;
  instanceType: string | null;
  launchTemplate: AutoScalingLaunchTemplateRef | null;
  protectedFromScaleIn: boolean;
  /** The EC2 state: the group keeps listing instances terminated outside it as InService. */
  ec2State: string | null;
}

export interface AutoScalingGroupTag {
  key: string;
  value: string;
  /** "Tag new instances" in the console. */
  propagateAtLaunch: boolean;
}

export interface AutoScalingGroupSummary {
  name: string;
  arn: string | null;
  /** Set only while the group is being deleted. */
  status: string | null;
  createdTime: string | null;
  launchTemplate: AutoScalingLaunchTemplateRef | null;
  launchConfigurationName: string | null;
  minSize: number;
  maxSize: number;
  desiredCapacity: number;
  availabilityZones: string[];
  subnetIds: string[];
  targetGroupArns: string[];
  loadBalancerNames: string[];
  healthCheckType: string | null;
  healthCheckGracePeriod: number | null;
  defaultCooldown: number | null;
  defaultInstanceWarmup: number | null;
  terminationPolicies: string[];
  suspendedProcesses: string[];
  maxInstanceLifetime: number | null;
  capacityRebalance: boolean;
  newInstancesProtectedFromScaleIn: boolean;
  instances: AutoScalingGroupInstance[];
  tags: AutoScalingGroupTag[];
}

export interface ScalingActivitySummary {
  activityId: string;
  statusCode: string | null;
  statusMessage: string | null;
  description: string | null;
  cause: string | null;
  progress: number | null;
  startTime: string | null;
  endTime: string | null;
}

export interface TargetTrackingSummary {
  metricType: string | null;
  resourceLabel: string | null;
  targetValue: number | null;
  disableScaleIn: boolean;
  /** A customized metric instead of a predefined one, which Playground cannot create. */
  customizedMetric: boolean;
}

export interface ScalingPolicySummary {
  policyName: string;
  policyArn: string | null;
  policyType: string | null;
  enabled: boolean;
  estimatedInstanceWarmup: number | null;
  targetTracking: TargetTrackingSummary | null;
  adjustmentType: string | null;
  scalingAdjustment: number | null;
  cooldown: number | null;
  alarmNames: string[];
}

export interface LaunchTemplateOption {
  launchTemplateId: string;
  launchTemplateName: string | null;
  defaultVersionNumber: number | null;
  latestVersionNumber: number | null;
  createTime: string | null;
}

export interface LaunchTemplateVersionSummary {
  launchTemplateId: string | null;
  launchTemplateName: string | null;
  versionNumber: number;
  versionDescription: string | null;
  defaultVersion: boolean;
  createTime: string | null;
  imageId: string | null;
  instanceType: string | null;
  keyName: string | null;
  securityGroupIds: string[];
  securityGroupNames: string[];
  requestSpotInstances: boolean;
}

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

/** The predefined metrics the console offers for a target tracking policy. */
export const TARGET_TRACKING_METRIC_TYPES = [
  'ASGAverageCPUUtilization',
  'ASGAverageNetworkIn',
  'ASGAverageNetworkOut',
  ALB_REQUEST_COUNT_METRIC,
] as const satisfies readonly MetricType[];

export type TargetTrackingMetricType = (typeof TARGET_TRACKING_METRIC_TYPES)[number];

export interface TargetTrackingPolicyInput {
  policyName: string;
  metricType: TargetTrackingMetricType;
  targetValue: number;
  instanceWarmup?: number;
  disableScaleIn: boolean;
  /** Required for ALBRequestCountPerTarget: the target group its load balancer forwards to. */
  targetGroupArn?: string;
}

export interface GroupSizeInput {
  minSize: number;
  maxSize: number;
  desiredCapacity: number;
}

export interface CreateAutoScalingGroupInput extends GroupSizeInput {
  name: string;
  launchTemplateId: string;
  /** $Default, $Latest or a version number. */
  launchTemplateVersion: string;
  subnetIds: string[];
  targetGroupArns: string[];
  healthCheckType: 'EC2' | 'ELB';
  healthCheckGracePeriod: number;
  tags: AutoScalingGroupTag[];
  scalingPolicy?: TargetTrackingPolicyInput;
}

export type AutoScalingGroupsServiceOptions = InstancesServiceOptions;

function toLaunchTemplateRef(
  specification: LaunchTemplateSpecification | undefined,
): AutoScalingLaunchTemplateRef | null {
  if (!specification) return null;
  return {
    launchTemplateId: specification.LaunchTemplateId ?? null,
    launchTemplateName: specification.LaunchTemplateName ?? null,
    version: specification.Version ?? null,
  };
}

function toGroupInstance(
  instance: AutoScalingInstance,
  ec2States: ReadonlyMap<string, string>,
): AutoScalingGroupInstance {
  const instanceId = instance.InstanceId ?? '';
  return {
    instanceId,
    lifecycleState: instance.LifecycleState ?? null,
    healthStatus: instance.HealthStatus ?? null,
    availabilityZone: instance.AvailabilityZone ?? null,
    instanceType: instance.InstanceType ?? null,
    launchTemplate: toLaunchTemplateRef(instance.LaunchTemplate),
    protectedFromScaleIn: instance.ProtectedFromScaleIn ?? false,
    ec2State: ec2States.get(instanceId) ?? null,
  };
}

function toGroupTag(tag: TagDescription): AutoScalingGroupTag {
  return {
    key: tag.Key ?? '',
    value: tag.Value ?? '',
    propagateAtLaunch: tag.PropagateAtLaunch ?? false,
  };
}

export function toAutoScalingGroupSummary(
  group: AutoScalingGroup,
  ec2States: ReadonlyMap<string, string> = new Map(),
): AutoScalingGroupSummary {
  return {
    name: group.AutoScalingGroupName ?? '',
    arn: group.AutoScalingGroupARN ?? null,
    status: group.Status ?? null,
    createdTime: toIsoTime(group.CreatedTime),
    launchTemplate: toLaunchTemplateRef(group.LaunchTemplate),
    launchConfigurationName: group.LaunchConfigurationName ?? null,
    minSize: group.MinSize ?? 0,
    maxSize: group.MaxSize ?? 0,
    desiredCapacity: group.DesiredCapacity ?? 0,
    availabilityZones: group.AvailabilityZones ?? [],
    subnetIds: (group.VPCZoneIdentifier ?? '').split(',').filter(Boolean),
    targetGroupArns: group.TargetGroupARNs ?? [],
    loadBalancerNames: group.LoadBalancerNames ?? [],
    healthCheckType: group.HealthCheckType ?? null,
    healthCheckGracePeriod: group.HealthCheckGracePeriod ?? null,
    defaultCooldown: group.DefaultCooldown ?? null,
    defaultInstanceWarmup: group.DefaultInstanceWarmup ?? null,
    terminationPolicies: group.TerminationPolicies ?? [],
    suspendedProcesses: (group.SuspendedProcesses ?? []).flatMap((process) =>
      process.ProcessName ? [process.ProcessName] : [],
    ),
    maxInstanceLifetime: group.MaxInstanceLifetime ?? null,
    capacityRebalance: group.CapacityRebalance ?? false,
    newInstancesProtectedFromScaleIn: group.NewInstancesProtectedFromScaleIn ?? false,
    instances: (group.Instances ?? []).map((instance) => toGroupInstance(instance, ec2States)),
    tags: (group.Tags ?? []).map(toGroupTag),
  };
}

export function toScalingActivitySummary(activity: Activity): ScalingActivitySummary {
  return {
    activityId: activity.ActivityId ?? '',
    statusCode: activity.StatusCode ?? null,
    statusMessage: activity.StatusMessage ?? null,
    description: activity.Description ?? null,
    cause: activity.Cause ?? null,
    progress: activity.Progress ?? null,
    startTime: toIsoTime(activity.StartTime),
    endTime: toIsoTime(activity.EndTime),
  };
}

export function toScalingPolicySummary(policy: ScalingPolicy): ScalingPolicySummary {
  const tracking = policy.TargetTrackingConfiguration;
  return {
    policyName: policy.PolicyName ?? '',
    policyArn: policy.PolicyARN ?? null,
    policyType: policy.PolicyType ?? null,
    enabled: policy.Enabled ?? true,
    estimatedInstanceWarmup: policy.EstimatedInstanceWarmup ?? null,
    targetTracking: tracking
      ? {
          metricType: tracking.PredefinedMetricSpecification?.PredefinedMetricType ?? null,
          resourceLabel: tracking.PredefinedMetricSpecification?.ResourceLabel ?? null,
          targetValue: tracking.TargetValue ?? null,
          disableScaleIn: tracking.DisableScaleIn ?? false,
          customizedMetric: tracking.CustomizedMetricSpecification !== undefined,
        }
      : null,
    adjustmentType: policy.AdjustmentType ?? null,
    scalingAdjustment: policy.ScalingAdjustment ?? null,
    cooldown: policy.Cooldown ?? null,
    alarmNames: (policy.Alarms ?? []).flatMap((alarm) =>
      alarm.AlarmName ? [alarm.AlarmName] : [],
    ),
  };
}

export function toLaunchTemplateOption(template: LaunchTemplate): LaunchTemplateOption {
  return {
    launchTemplateId: template.LaunchTemplateId ?? '',
    launchTemplateName: template.LaunchTemplateName ?? null,
    defaultVersionNumber: template.DefaultVersionNumber ?? null,
    latestVersionNumber: template.LatestVersionNumber ?? null,
    createTime: toIsoTime(template.CreateTime),
  };
}

export function toLaunchTemplateVersionSummary(
  version: LaunchTemplateVersion,
): LaunchTemplateVersionSummary {
  const data = version.LaunchTemplateData ?? {};
  // Security groups can also sit on the network interfaces of the template
  const interfaceGroupIds = (data.NetworkInterfaces ?? []).flatMap((item) => item.Groups ?? []);
  return {
    launchTemplateId: version.LaunchTemplateId ?? null,
    launchTemplateName: version.LaunchTemplateName ?? null,
    versionNumber: version.VersionNumber ?? 0,
    versionDescription: version.VersionDescription ?? null,
    defaultVersion: version.DefaultVersion ?? false,
    createTime: toIsoTime(version.CreateTime),
    imageId: data.ImageId ?? null,
    instanceType: data.InstanceType ?? null,
    keyName: data.KeyName ?? null,
    securityGroupIds: [...new Set([...(data.SecurityGroupIds ?? []), ...interfaceGroupIds])],
    securityGroupNames: data.SecurityGroups ?? [],
    requestSpotInstances: data.InstanceMarketOptions?.MarketType === SPOT_MARKET_TYPE,
  };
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

function isLeaving(instance: AutoScalingInstance): boolean {
  return (instance.LifecycleState ?? '').startsWith(TERMINATING_STATE_PREFIX);
}

export function createAutoScalingGroupsService(
  clients: Ec2Context,
  options: AutoScalingGroupsServiceOptions = {},
) {
  const getAutoScaling: () => AutoScalingClient = clients.autoScaling;
  const getEc2: () => EC2Client = clients.ec2;
  const getElbv2: () => ElasticLoadBalancingV2Client = clients.elbv2;
  // Terminating twice is harmless, and it already waits and removes the leftover root volumes
  const instances = createInstancesService(clients, options);

  async function describeGroups(names?: readonly string[]): Promise<AutoScalingGroup[]> {
    const groups: AutoScalingGroup[] = [];
    const pages = paginateDescribeAutoScalingGroups(
      { client: getAutoScaling() },
      { AutoScalingGroupNames: names ? [...names] : undefined },
    );
    for await (const page of pages) {
      groups.push(...(page.AutoScalingGroups ?? []));
    }
    return groups;
  }

  async function describeGroup(name: string): Promise<AutoScalingGroup> {
    const response = await getAutoScaling().send(
      new DescribeAutoScalingGroupsCommand({ AutoScalingGroupNames: [name] }),
    );
    const group = response.AutoScalingGroups?.find((item) => item.AutoScalingGroupName === name);
    if (!group) {
      throw new AutoScalingRequestError(
        'AutoScalingGroupNotFound',
        `The Auto Scaling group ${name} does not exist.`,
      );
    }
    return group;
  }

  /** EC2 states by instance ID; a filter, because the emulator calls unknown IDs malformed. */
  async function describeEc2States(instanceIds: readonly string[]): Promise<Map<string, string>> {
    const states = new Map<string, string>();
    if (instanceIds.length === 0) return states;
    const pages = paginateDescribeInstances(
      { client: getEc2() },
      { Filters: [{ Name: 'instance-id', Values: [...instanceIds] }] },
    );
    for await (const page of pages) {
      const found: Ec2Instance[] = (page.Reservations ?? []).flatMap(
        (item) => item.Instances ?? [],
      );
      for (const instance of found) {
        if (instance.InstanceId && instance.State?.Name) {
          states.set(instance.InstanceId, instance.State.Name);
        }
      }
    }
    return states;
  }

  function instanceIdsOf(groups: readonly AutoScalingGroup[]): string[] {
    return groups.flatMap((group) =>
      (group.Instances ?? []).flatMap((instance) =>
        instance.InstanceId ? [instance.InstanceId] : [],
      ),
    );
  }

  async function listAutoScalingGroups(): Promise<AutoScalingGroupSummary[]> {
    const groups = await describeGroups();
    const states = await describeEc2States(instanceIdsOf(groups));
    return groups.map((group) => toAutoScalingGroupSummary(group, states));
  }

  async function getAutoScalingGroup(name: string): Promise<AutoScalingGroupSummary> {
    const group = await describeGroup(name);
    return toAutoScalingGroupSummary(group, await describeEc2States(instanceIdsOf([group])));
  }

  async function findApplicationLoadBalancerLabel(targetGroupArn: string): Promise<string> {
    const response = await getElbv2().send(
      new DescribeTargetGroupsCommand({ TargetGroupArns: [targetGroupArn] }),
    );
    const targetGroup = response.TargetGroups?.[0];
    const label = (targetGroup?.LoadBalancerArns ?? [])
      .filter((arn) => toTargetGroupLoadBalancer(arn).type === APPLICATION_LOAD_BALANCER_TYPE)
      .map((arn) => albResourceLabel(arn, targetGroupArn))
      .find((candidate): candidate is string => candidate !== null);
    if (!label) {
      throw new AutoScalingRequestError(
        'ValidationError',
        `The target group ${targetGroup?.TargetGroupName ?? targetGroupArn} is not used by an Application Load Balancer.`,
      );
    }
    return label;
  }

  async function createScalingPolicy(
    groupName: string,
    input: TargetTrackingPolicyInput,
  ): Promise<ScalingPolicySummary> {
    const resourceLabel =
      input.metricType === ALB_REQUEST_COUNT_METRIC && input.targetGroupArn
        ? await findApplicationLoadBalancerLabel(input.targetGroupArn)
        : undefined;
    await getAutoScaling().send(
      new PutScalingPolicyCommand({
        AutoScalingGroupName: groupName,
        PolicyName: input.policyName,
        PolicyType: TARGET_TRACKING_POLICY_TYPE,
        EstimatedInstanceWarmup: input.instanceWarmup,
        TargetTrackingConfiguration: {
          PredefinedMetricSpecification: {
            PredefinedMetricType: input.metricType,
            ResourceLabel: resourceLabel,
          },
          TargetValue: input.targetValue,
          DisableScaleIn: input.disableScaleIn,
        },
      }),
    );
    const response = await getAutoScaling().send(
      new DescribePoliciesCommand({
        AutoScalingGroupName: groupName,
        PolicyNames: [input.policyName],
      }),
    );
    const policy = response.ScalingPolicies?.[0];
    if (!policy) {
      throw new AutoScalingRequestError(
        'ScalingPolicyNotFound',
        `The scaling policy ${input.policyName} does not exist.`,
      );
    }
    return toScalingPolicySummary(policy);
  }

  async function createAutoScalingGroup(
    input: CreateAutoScalingGroupInput,
  ): Promise<AutoScalingGroupSummary> {
    await getAutoScaling().send(
      new CreateAutoScalingGroupCommand({
        AutoScalingGroupName: input.name,
        LaunchTemplate: {
          LaunchTemplateId: input.launchTemplateId,
          Version: input.launchTemplateVersion,
        },
        MinSize: input.minSize,
        MaxSize: input.maxSize,
        DesiredCapacity: input.desiredCapacity,
        VPCZoneIdentifier: input.subnetIds.join(','),
        TargetGroupARNs: input.targetGroupArns.length > 0 ? input.targetGroupArns : undefined,
        HealthCheckType: input.healthCheckType,
        HealthCheckGracePeriod: input.healthCheckGracePeriod,
        Tags: input.tags.map((tag) => ({
          Key: tag.key,
          Value: tag.value,
          PropagateAtLaunch: tag.propagateAtLaunch,
        })),
      }),
    );
    if (input.scalingPolicy) await createScalingPolicy(input.name, input.scalingPolicy);
    return getAutoScalingGroup(input.name);
  }

  /**
   * A scale-in terminates instances in the same call; once they are terminated, their root
   * volumes, which the emulator leaves in-use, are deleted as well.
   */
  async function updateGroupSize(name: string, size: GroupSizeInput): Promise<void> {
    const before = instanceIdsOf([await describeGroup(name)]);
    await getAutoScaling().send(
      new UpdateAutoScalingGroupCommand({
        AutoScalingGroupName: name,
        MinSize: size.minSize,
        MaxSize: size.maxSize,
        DesiredCapacity: size.desiredCapacity,
      }),
    );
    if (size.desiredCapacity >= before.length) return;
    const staying = new Set(
      ((await describeGroup(name)).Instances ?? [])
        .filter((instance) => !isLeaving(instance))
        .flatMap((instance) => (instance.InstanceId ? [instance.InstanceId] : [])),
    );
    const leaving = before.filter((instanceId) => !staying.has(instanceId));
    if (leaving.length > 0) await instances.terminateInstances(leaving);
  }

  /** ForceDelete terminates the group's instances; their root volumes are deleted after. */
  async function deleteAutoScalingGroup(name: string): Promise<void> {
    const instanceIds = instanceIdsOf([await describeGroup(name)]);
    await getAutoScaling().send(
      new DeleteAutoScalingGroupCommand({ AutoScalingGroupName: name, ForceDelete: true }),
    );
    if (instanceIds.length > 0) await instances.terminateInstances(instanceIds);
  }

  async function listScalingActivities(name: string): Promise<ScalingActivitySummary[]> {
    const activities: ScalingActivitySummary[] = [];
    const pages = paginateDescribeScalingActivities(
      { client: getAutoScaling() },
      { AutoScalingGroupName: name },
    );
    for await (const page of pages) {
      activities.push(...(page.Activities ?? []).map(toScalingActivitySummary));
    }
    return activities;
  }

  async function listScalingPolicies(name: string): Promise<ScalingPolicySummary[]> {
    const policies: ScalingPolicySummary[] = [];
    const pages = paginateDescribePolicies(
      { client: getAutoScaling() },
      { AutoScalingGroupName: name },
    );
    for await (const page of pages) {
      policies.push(...(page.ScalingPolicies ?? []).map(toScalingPolicySummary));
    }
    return policies;
  }

  async function listLaunchTemplateOptions(): Promise<LaunchTemplateOption[]> {
    const templates: LaunchTemplateOption[] = [];
    for await (const page of paginateDescribeLaunchTemplates({ client: getEc2() }, {})) {
      templates.push(...(page.LaunchTemplates ?? []).map(toLaunchTemplateOption));
    }
    return templates;
  }

  /** Every version of a template, newest first as the emulator lists them. */
  async function listLaunchTemplateVersions(
    launchTemplateId: string,
  ): Promise<LaunchTemplateVersionSummary[]> {
    const versions: LaunchTemplateVersionSummary[] = [];
    const pages = paginateDescribeLaunchTemplateVersions(
      { client: getEc2() },
      { LaunchTemplateId: launchTemplateId },
    );
    for await (const page of pages) {
      versions.push(...(page.LaunchTemplateVersions ?? []).map(toLaunchTemplateVersionSummary));
    }
    return versions.sort((first, second) => second.versionNumber - first.versionNumber);
  }

  async function listTargetGroupOptions(): Promise<TargetGroupOption[]> {
    const targetGroups: TargetGroupOption[] = [];
    for await (const page of paginateDescribeTargetGroups({ client: getElbv2() }, {})) {
      targetGroups.push(...(page.TargetGroups ?? []).map(toTargetGroupOption));
    }
    return targetGroups;
  }

  return {
    listAutoScalingGroups,
    getAutoScalingGroup,
    createAutoScalingGroup,
    updateGroupSize,
    deleteAutoScalingGroup,
    listScalingActivities,
    listScalingPolicies,
    createScalingPolicy,
    listLaunchTemplateOptions,
    listLaunchTemplateVersions,
    listTargetGroupOptions,
  };
}

export type AutoScalingGroupsService = ReturnType<typeof createAutoScalingGroupsService>;
