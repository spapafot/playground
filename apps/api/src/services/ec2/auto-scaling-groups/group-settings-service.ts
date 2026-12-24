import {
  AttachLoadBalancerTargetGroupsCommand,
  type AutoScalingClient,
  type AutoScalingGroup,
  CreateOrUpdateTagsCommand,
  DeleteNotificationConfigurationCommand,
  DeleteTagsCommand,
  type DeletionProtection,
  DetachLoadBalancerTargetGroupsCommand,
  DisableMetricsCollectionCommand,
  EnableMetricsCollectionCommand,
  paginateDescribeNotificationConfigurations,
  PutNotificationConfigurationCommand,
  ResumeProcessesCommand,
  SuspendProcessesCommand,
  UpdateAutoScalingGroupCommand,
} from '@aws-sdk/client-auto-scaling';
import { GetTopicAttributesCommand, paginateListTopics } from '@aws-sdk/client-sns';
import type { Ec2Context } from '../ec2-context.js';
import { AutoScalingRequestError, describeGroup } from './group-lookup.js';
import {
  assertMaintenancePolicyUnchanged,
  type InstanceMaintenancePolicyChange,
  toInstanceMaintenancePolicyInput,
} from './instance-maintenance.js';
import { type LaunchTemplateChoice, launchTemplateParameters } from './mixed-instances.js';

const TAG_RESOURCE_TYPE = 'auto-scaling-group';
/** Detailed group metrics have one granularity. */
const METRICS_GRANULARITY = '1Minute';
/** What UpdateAutoScalingGroup takes, and the emulator answers, for no default warmup. */
export const NO_INSTANCE_WARMUP = -1;

export const SCALING_PROCESSES = [
  'Launch',
  'Terminate',
  'HealthCheck',
  'ReplaceUnhealthy',
  'AZRebalance',
  'AlarmNotification',
  'ScheduledActions',
  'AddToLoadBalancer',
  'InstanceRefresh',
] as const;

export const NOTIFICATION_TYPES = [
  'autoscaling:EC2_INSTANCE_LAUNCH',
  'autoscaling:EC2_INSTANCE_TERMINATE',
  'autoscaling:EC2_INSTANCE_LAUNCH_ERROR',
  'autoscaling:EC2_INSTANCE_TERMINATE_ERROR',
] as const;

export const TERMINATION_POLICIES = [
  'Default',
  'AllocationStrategy',
  'OldestLaunchTemplate',
  'OldestLaunchConfiguration',
  'ClosestToNextInstanceHour',
  'NewestInstance',
  'OldestInstance',
] as const;

export const DELETION_PROTECTIONS = [
  'none',
  'prevent-force-deletion',
  'prevent-all-deletion',
] as const satisfies readonly DeletionProtection[];

export interface GroupTagInput {
  key: string;
  value: string;
  propagateAtLaunch: boolean;
}

export interface NotificationInput {
  topicArn: string;
  types: string[];
}

/**
 * Only the settings that are present change. Lists that others can change as well, such as the
 * target groups, come as differences, so that a save undoes nothing that changed elsewhere.
 */
export interface GroupSettingsInput {
  launchTemplate?: LaunchTemplateChoice;
  addedSubnetIds?: string[];
  removedSubnetIds?: string[];
  addedTargetGroupArns?: string[];
  removedTargetGroupArns?: string[];
  healthCheckType?: 'EC2' | 'ELB';
  healthCheckGracePeriod?: number;
  defaultCooldown?: number;
  /** null turns the default warmup off. */
  defaultInstanceWarmup?: number | null;
  /** Seconds; null lets instances live on. */
  maxInstanceLifetime?: number | null;
  terminationPolicies?: string[];
  newInstancesProtectedFromScaleIn?: boolean;
  capacityRebalance?: boolean;
  deletionProtection?: (typeof DELETION_PROTECTIONS)[number];
  instanceMaintenancePolicy?: InstanceMaintenancePolicyChange;
}

/** The events of a topic that has a notification; events that are not named stay. */
export interface NotificationChanges {
  topicArn: string;
  addedTypes: string[];
  removedTypes: string[];
}

export interface SuspendedProcessChanges {
  suspended: string[];
  resumed: string[];
}

export interface NotificationTopicOption {
  topicArn: string;
  name: string;
}

function toSubnetIds(group: AutoScalingGroup, input: GroupSettingsInput): string | undefined {
  const { addedSubnetIds: added = [], removedSubnetIds: removed = [] } = input;
  if (added.length === 0 && removed.length === 0) return undefined;
  const current = group.VPCZoneIdentifier?.split(',').filter(Boolean) ?? [];
  const next = new Set([...current.filter((subnetId) => !removed.includes(subnetId)), ...added]);
  if (next.size === 0) {
    throw new AutoScalingRequestError('ValidationError', 'The group needs at least one subnet.');
  }
  return [...next].join(',');
}

/** The settings of a group that have their own dialogs: processes, tags, metrics, notifications. */
export function createGroupSettingsService(clients: Ec2Context) {
  const getAutoScaling: () => AutoScalingClient = clients.autoScaling;

  async function changeTargetGroups(
    group: AutoScalingGroup,
    { addedTargetGroupArns = [], removedTargetGroupArns = [] }: GroupSettingsInput,
  ): Promise<void> {
    const current = group.TargetGroupARNs ?? [];
    const target = { AutoScalingGroupName: group.AutoScalingGroupName };
    const added = addedTargetGroupArns.filter((arn) => !current.includes(arn));
    const removed = removedTargetGroupArns.filter((arn) => current.includes(arn));
    if (added.length > 0) {
      await getAutoScaling().send(
        new AttachLoadBalancerTargetGroupsCommand({ ...target, TargetGroupARNs: added }),
      );
    }
    if (removed.length > 0) {
      await getAutoScaling().send(
        new DetachLoadBalancerTargetGroupsCommand({ ...target, TargetGroupARNs: removed }),
      );
    }
  }

  async function updateSettings(name: string, input: GroupSettingsInput): Promise<void> {
    const group = await describeGroup(getAutoScaling(), name);
    const maintenance = input.instanceMaintenancePolicy;
    if (maintenance) assertMaintenancePolicyUnchanged(group, maintenance);
    await getAutoScaling().send(
      new UpdateAutoScalingGroupCommand({
        AutoScalingGroupName: name,
        ...(input.launchTemplate && launchTemplateParameters(group, input.launchTemplate)),
        VPCZoneIdentifier: toSubnetIds(group, input),
        HealthCheckType: input.healthCheckType,
        HealthCheckGracePeriod: input.healthCheckGracePeriod,
        DefaultCooldown: input.defaultCooldown,
        DefaultInstanceWarmup:
          input.defaultInstanceWarmup === null ? NO_INSTANCE_WARMUP : input.defaultInstanceWarmup,
        MaxInstanceLifetime: input.maxInstanceLifetime === null ? 0 : input.maxInstanceLifetime,
        TerminationPolicies: input.terminationPolicies,
        NewInstancesProtectedFromScaleIn: input.newInstancesProtectedFromScaleIn,
        CapacityRebalance: input.capacityRebalance,
        DeletionProtection: input.deletionProtection,
        InstanceMaintenancePolicy:
          maintenance && toInstanceMaintenancePolicyInput(maintenance.policy),
      }),
    );
    await changeTargetGroups(group, input);
  }

  async function changeSuspendedProcesses(
    name: string,
    { suspended, resumed }: SuspendedProcessChanges,
  ): Promise<void> {
    // Without a list, both calls change every process
    if (suspended.length > 0) {
      await getAutoScaling().send(
        new SuspendProcessesCommand({ AutoScalingGroupName: name, ScalingProcesses: suspended }),
      );
    }
    if (resumed.length > 0) {
      await getAutoScaling().send(
        new ResumeProcessesCommand({ AutoScalingGroupName: name, ScalingProcesses: resumed }),
      );
    }
  }

  async function setTags(name: string, tags: GroupTagInput[]): Promise<void> {
    const group = await describeGroup(getAutoScaling(), name);
    const current = group.Tags ?? [];
    const keys = tags.map((tag) => tag.key);
    const removed = current.filter((tag) => tag.Key !== undefined && !keys.includes(tag.Key));
    const changed = tags.filter((tag) => {
      const old = current.find((candidate) => candidate.Key === tag.key);
      return (
        !old ||
        (old.Value ?? '') !== tag.value ||
        (old.PropagateAtLaunch ?? false) !== tag.propagateAtLaunch
      );
    });
    const target = { ResourceId: name, ResourceType: TAG_RESOURCE_TYPE };
    if (removed.length > 0) {
      await getAutoScaling().send(
        new DeleteTagsCommand({ Tags: removed.map((tag) => ({ ...target, Key: tag.Key })) }),
      );
    }
    if (changed.length > 0) {
      await getAutoScaling().send(
        new CreateOrUpdateTagsCommand({
          Tags: changed.map((tag) => ({
            ...target,
            Key: tag.key,
            Value: tag.value,
            PropagateAtLaunch: tag.propagateAtLaunch,
          })),
        }),
      );
    }
  }

  async function setGroupMetrics(name: string, enabled: boolean): Promise<void> {
    if (enabled) {
      await getAutoScaling().send(
        new EnableMetricsCollectionCommand({
          AutoScalingGroupName: name,
          Granularity: METRICS_GRANULARITY,
        }),
      );
      return;
    }
    await getAutoScaling().send(
      new DisableMetricsCollectionCommand({ AutoScalingGroupName: name }),
    );
  }

  async function listNotifications(name: string): Promise<NotificationInput[]> {
    const typesByTopic = new Map<string, string[]>();
    const pages = paginateDescribeNotificationConfigurations(
      { client: getAutoScaling() },
      { AutoScalingGroupNames: [name] },
    );
    for await (const page of pages) {
      for (const { TopicARN, NotificationType } of page.NotificationConfigurations ?? []) {
        if (!TopicARN || !NotificationType) continue;
        typesByTopic.set(TopicARN, [...(typesByTopic.get(TopicARN) ?? []), NotificationType]);
      }
    }
    return [...typesByTopic].map(([topicArn, types]) => ({ topicArn, types }));
  }

  /** Replaces the events of the topic. The emulator accepts a missing topic, so it is read first. */
  async function putNotification(name: string, input: NotificationInput): Promise<void> {
    await clients.sns().send(new GetTopicAttributesCommand({ TopicArn: input.topicArn }));
    await getAutoScaling().send(
      new PutNotificationConfigurationCommand({
        AutoScalingGroupName: name,
        TopicARN: input.topicArn,
        NotificationTypes: input.types,
      }),
    );
  }

  async function findNotification(name: string, topicArn: string) {
    return (await listNotifications(name)).find((item) => item.topicArn === topicArn);
  }

  /** The call would replace the events of a topic that has a notification, so it is looked up. */
  async function createNotification(name: string, input: NotificationInput): Promise<void> {
    if (await findNotification(name, input.topicArn)) {
      throw new AutoScalingRequestError(
        'AlreadyExistsFault',
        'The group already has a notification for this topic.',
      );
    }
    await putNotification(name, input);
  }

  async function updateNotification(name: string, changes: NotificationChanges): Promise<void> {
    const { topicArn, addedTypes, removedTypes } = changes;
    const current = await findNotification(name, topicArn);
    if (!current) {
      throw new AutoScalingRequestError(
        'NotificationNotFound',
        'The group no longer has a notification for this topic.',
      );
    }
    const kept = current.types.filter((type) => !removedTypes.includes(type));
    const types = [...new Set([...kept, ...addedTypes])];
    if (types.length === 0) {
      throw new AutoScalingRequestError('ValidationError', 'A notification needs an event type.');
    }
    await putNotification(name, { topicArn, types });
  }

  async function deleteNotification(name: string, topicArn: string): Promise<void> {
    await getAutoScaling().send(
      new DeleteNotificationConfigurationCommand({
        AutoScalingGroupName: name,
        TopicARN: topicArn,
      }),
    );
  }

  async function listTopicOptions(): Promise<NotificationTopicOption[]> {
    const topics: NotificationTopicOption[] = [];
    for await (const page of paginateListTopics({ client: clients.sns() }, {})) {
      for (const { TopicArn } of page.Topics ?? []) {
        if (TopicArn) topics.push({ topicArn: TopicArn, name: TopicArn.split(':').at(-1) ?? '' });
      }
    }
    return topics;
  }

  return {
    updateSettings,
    changeSuspendedProcesses,
    setTags,
    setGroupMetrics,
    listNotifications,
    createNotification,
    updateNotification,
    deleteNotification,
    listTopicOptions,
  };
}
