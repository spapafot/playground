import {
  type Activity,
  type AutoScalingClient,
  type AutoScalingGroup,
  CreateAutoScalingGroupCommand,
  DeleteAutoScalingGroupCommand,
  type Instance as AutoScalingInstance,
  type LaunchTemplateSpecification,
  type TagDescription,
  UpdateAutoScalingGroupCommand,
  paginateDescribeAutoScalingGroups,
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
  type ElasticLoadBalancingV2Client,
  paginateDescribeTargetGroups,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import type { Ec2Context } from '../ec2-context.js';
import { toIsoTime } from '../ec2-mappers.js';
import {
  createInstancesService,
  type InstancesServiceOptions,
} from '../instances/instances-service.js';
import { withSharedVolumesKept } from '../instances/shared-volumes.js';
import { describeGroup, describeWarmPool } from './group-lookup.js';
import {
  createGroupSettingsService,
  NO_INSTANCE_WARMUP,
  type NotificationInput,
} from './group-settings-service.js';
import {
  type InstanceMaintenancePolicySummary,
  toInstanceMaintenancePolicy,
  toInstanceMaintenancePolicyInput,
} from './instance-maintenance.js';
import {
  launchTemplateOf,
  type MixedInstancesSummary,
  toMixedInstancesSummary,
} from './mixed-instances.js';
import {
  createScalingPoliciesService,
  type TargetTrackingPolicyInput,
} from './scaling-policies-service.js';
import { type TargetGroupOption, toTargetGroupOption } from './target-group-options.js';

const SPOT_MARKET_TYPE = 'spot';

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
  /** Of the mixed instances policy when the group has one. */
  launchTemplate: AutoScalingLaunchTemplateRef | null;
  /** null for a group with a launch template only. */
  mixedInstancesPolicy: MixedInstancesSummary | null;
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
  /** none, prevent-force-deletion or prevent-all-deletion */
  deletionProtection: string;
  /** null for a group without one, which replaces instances with the default behavior. */
  instanceMaintenancePolicy: InstanceMaintenancePolicySummary | null;
  /** The group metrics CloudWatch collects; empty when they are off. */
  enabledMetrics: string[];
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

export interface GroupSizeInput {
  minSize: number;
  maxSize: number;
  desiredCapacity: number;
}

/** Only what the user changed: a scaling policy can change the desired capacity at any time. */
export type GroupSizeChanges = Partial<GroupSizeInput>;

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
  instanceMaintenancePolicy?: InstanceMaintenancePolicySummary;
  scalingPolicy?: TargetTrackingPolicyInput;
  notifications?: NotificationInput[];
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
    launchTemplate: toLaunchTemplateRef(launchTemplateOf(group)),
    mixedInstancesPolicy: toMixedInstancesSummary(group.MixedInstancesPolicy),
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
    // The emulator answers -1 and 0 after the two settings are turned off
    defaultInstanceWarmup:
      group.DefaultInstanceWarmup === NO_INSTANCE_WARMUP
        ? null
        : (group.DefaultInstanceWarmup ?? null),
    terminationPolicies: group.TerminationPolicies ?? [],
    suspendedProcesses: (group.SuspendedProcesses ?? []).flatMap((process) =>
      process.ProcessName ? [process.ProcessName] : [],
    ),
    maxInstanceLifetime: group.MaxInstanceLifetime || null,
    capacityRebalance: group.CapacityRebalance ?? false,
    newInstancesProtectedFromScaleIn: group.NewInstancesProtectedFromScaleIn ?? false,
    deletionProtection: group.DeletionProtection ?? 'none',
    instanceMaintenancePolicy: toInstanceMaintenancePolicy(group.InstanceMaintenancePolicy),
    enabledMetrics: (group.EnabledMetrics ?? []).flatMap((metric) =>
      metric.Metric ? [metric.Metric] : [],
    ),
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

export function createAutoScalingGroupsService(
  clients: Ec2Context,
  options: AutoScalingGroupsServiceOptions = {},
) {
  const getAutoScaling: () => AutoScalingClient = clients.autoScaling;
  const getEc2: () => EC2Client = clients.ec2;
  const getElbv2: () => ElasticLoadBalancingV2Client = clients.elbv2;
  const instances = createInstancesService(clients, options);
  const scalingPolicies = createScalingPoliciesService(clients);
  const settings = createGroupSettingsService(clients);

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
    const group = await describeGroup(getAutoScaling(), name);
    return toAutoScalingGroupSummary(group, await describeEc2States(instanceIdsOf([group])));
  }

  /** Leaves no group behind when its scaling policy or a notification is refused. */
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
        InstanceMaintenancePolicy:
          input.instanceMaintenancePolicy &&
          toInstanceMaintenancePolicyInput(input.instanceMaintenancePolicy),
        Tags: input.tags.map((tag) => ({
          Key: tag.key,
          Value: tag.value,
          PropagateAtLaunch: tag.propagateAtLaunch,
        })),
      }),
    );
    try {
      if (input.scalingPolicy) {
        await scalingPolicies.createScalingPolicy(input.name, input.scalingPolicy);
      }
      for (const notification of input.notifications ?? []) {
        await settings.createNotification(input.name, notification);
      }
    } catch (error) {
      await deleteAutoScalingGroup(input.name).catch(() => undefined);
      throw error;
    }
    return getAutoScalingGroup(input.name);
  }

  /**
   * Auto Scaling alone decides which instances a scale-in ends: a lifecycle hook can hold one, and
   * a warm pool can take one back.
   */
  async function updateGroupSize(name: string, size: GroupSizeChanges): Promise<void> {
    const group = await describeGroup(getAutoScaling(), name);
    // A maximum below the desired capacity lowers that as well
    const newLimit = size.desiredCapacity ?? size.maxSize;
    const isScaleIn = newLimit !== undefined && newLimit < (group.DesiredCapacity ?? 0);
    const volumes = await instances.listOwnedVolumes(isScaleIn ? instanceIdsOf([group]) : []);
    await getAutoScaling().send(
      new UpdateAutoScalingGroupCommand({
        AutoScalingGroupName: name,
        MinSize: size.minSize,
        MaxSize: size.maxSize,
        DesiredCapacity: size.desiredCapacity,
      }),
    );
    await instances.deleteVolumesOfEnded(volumes);
  }

  /** ForceDelete terminates the instances of the group and of its warm pool. */
  async function deleteAutoScalingGroup(name: string): Promise<void> {
    const group = await describeGroup(getAutoScaling(), name);
    const warmPool = await describeWarmPool(getAutoScaling(), name);
    const instanceIds = instanceIdsOf([group, { ...group, Instances: warmPool.instances }]);
    const volumes = await withSharedVolumesKept(getEc2(), instanceIds, async () => {
      const owned = await instances.listOwnedVolumes(instanceIds);
      await getAutoScaling().send(
        new DeleteAutoScalingGroupCommand({ AutoScalingGroupName: name, ForceDelete: true }),
      );
      return owned;
    });
    await instances.deleteVolumesOfEnded(volumes);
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
    listLaunchTemplateOptions,
    listLaunchTemplateVersions,
    listTargetGroupOptions,
  };
}

export type AutoScalingGroupsService = ReturnType<typeof createAutoScalingGroupsService>;
