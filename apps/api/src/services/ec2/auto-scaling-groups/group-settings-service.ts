import {
  AttachLoadBalancerTargetGroupsCommand,
  type AutoScalingClient,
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
import { describeGroup } from './group-lookup.js';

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

/** Only the settings that are present change. */
export interface GroupSettingsInput {
  launchTemplate?: { launchTemplateId: string; version: string };
  subnetIds?: string[];
  targetGroupArns?: string[];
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
}

export interface NotificationTopicOption {
  topicArn: string;
  name: string;
}

function missingFrom(items: readonly string[], others: readonly string[]): string[] {
  return items.filter((item) => !others.includes(item));
}

/** The settings of a group that have their own dialogs: processes, tags, metrics, notifications. */
export function createGroupSettingsService(clients: Ec2Context) {
  const getAutoScaling: () => AutoScalingClient = clients.autoScaling;

  async function setTargetGroups(name: string, current: string[], next: string[]): Promise<void> {
    const added = missingFrom(next, current);
    const removed = missingFrom(current, next);
    if (added.length > 0) {
      await getAutoScaling().send(
        new AttachLoadBalancerTargetGroupsCommand({
          AutoScalingGroupName: name,
          TargetGroupARNs: added,
        }),
      );
    }
    if (removed.length > 0) {
      await getAutoScaling().send(
        new DetachLoadBalancerTargetGroupsCommand({
          AutoScalingGroupName: name,
          TargetGroupARNs: removed,
        }),
      );
    }
  }

  async function updateSettings(name: string, input: GroupSettingsInput): Promise<void> {
    const group = await describeGroup(getAutoScaling(), name);
    await getAutoScaling().send(
      new UpdateAutoScalingGroupCommand({
        AutoScalingGroupName: name,
        LaunchTemplate: input.launchTemplate && {
          LaunchTemplateId: input.launchTemplate.launchTemplateId,
          Version: input.launchTemplate.version,
        },
        VPCZoneIdentifier: input.subnetIds?.join(','),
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
      }),
    );
    if (input.targetGroupArns) {
      await setTargetGroups(name, group.TargetGroupARNs ?? [], input.targetGroupArns);
    }
  }

  /** Suspends the listed processes and resumes every other one. */
  async function setSuspendedProcesses(name: string, processes: string[]): Promise<void> {
    const group = await describeGroup(getAutoScaling(), name);
    const current = (group.SuspendedProcesses ?? []).flatMap((process) =>
      process.ProcessName ? [process.ProcessName] : [],
    );
    const suspended = missingFrom(processes, current);
    const resumed = missingFrom(current, processes);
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
  async function setNotification(name: string, input: NotificationInput): Promise<void> {
    await clients.sns().send(new GetTopicAttributesCommand({ TopicArn: input.topicArn }));
    await getAutoScaling().send(
      new PutNotificationConfigurationCommand({
        AutoScalingGroupName: name,
        TopicARN: input.topicArn,
        NotificationTypes: input.types,
      }),
    );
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
    setSuspendedProcesses,
    setTags,
    setGroupMetrics,
    listNotifications,
    setNotification,
    deleteNotification,
    listTopicOptions,
  };
}
