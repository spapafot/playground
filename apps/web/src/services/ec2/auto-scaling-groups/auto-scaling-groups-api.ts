import { request } from '../../../api/client';
import type { MetricSeries } from '../../../components/MetricChart';
import type { MetricTimeWindow } from '../../../components/metric-time-range';
import { metricsQueryString } from '../shared/metrics-query-string';
import type {
  AutoScalingGroupSummary,
  AutoScalingGroupTag,
  CreateAutoScalingGroupInput,
  ExecutePolicyInput,
  GroupNotification,
  GroupSettingsInput,
  GroupSizeChanges,
  InstanceRefreshSummary,
  LaunchTemplateOption,
  LaunchTemplateVersionSummary,
  LeavingInstancesInput,
  LifecycleHookChanges,
  LifecycleHookInput,
  LifecycleHookSummary,
  NotificationChanges,
  NotificationTopicOption,
  PolicyForecast,
  ScalingActivitySummary,
  ScalingAlarmOption,
  ScalingPolicyChanges,
  ScalingPolicyInput,
  ScalingPolicySummary,
  ScheduledActionChanges,
  ScheduledActionInput,
  ScheduledActionSummary,
  StartInstanceRefreshInput,
  SuspendedProcessChanges,
  TargetGroupOption,
  WarmPoolChanges,
  WarmPoolInput,
  WarmPoolSummary,
} from './auto-scaling-groups-types';

const GROUPS_API_PATH = '/ec2/auto-scaling-groups';
const OPTIONS_API_PATH = `${GROUPS_API_PATH}/options`;

function groupPath(name: string): string {
  return `${GROUPS_API_PATH}/${encodeURIComponent(name)}`;
}

function policyPath(groupName: string, policyName: string): string {
  return `${groupPath(groupName)}/policies/${encodeURIComponent(policyName)}`;
}

function scheduledActionPath(groupName: string, actionName: string): string {
  return `${groupPath(groupName)}/scheduled-actions/${encodeURIComponent(actionName)}`;
}

function lifecycleHookPath(groupName: string, hookName: string): string {
  return `${groupPath(groupName)}/lifecycle-hooks/${encodeURIComponent(hookName)}`;
}

export const autoScalingGroupsApi = {
  listGroups: async (): Promise<AutoScalingGroupSummary[]> =>
    (await request<{ autoScalingGroups: AutoScalingGroupSummary[] }>(GROUPS_API_PATH))
      .autoScalingGroups,

  getGroup: async (name: string): Promise<AutoScalingGroupSummary> =>
    (await request<{ autoScalingGroup: AutoScalingGroupSummary }>(groupPath(name)))
      .autoScalingGroup,

  createGroup: async (input: CreateAutoScalingGroupInput): Promise<AutoScalingGroupSummary> =>
    (
      await request<{ autoScalingGroup: AutoScalingGroupSummary }>(GROUPS_API_PATH, {
        method: 'POST',
        body: input,
      })
    ).autoScalingGroup,

  updateGroupSize: (name: string, changes: GroupSizeChanges): Promise<void> =>
    request<void>(groupPath(name), { method: 'PATCH', body: changes }),

  deleteGroup: (name: string): Promise<void> =>
    request<void>(groupPath(name), { method: 'DELETE' }),

  listActivities: async (name: string): Promise<ScalingActivitySummary[]> =>
    (await request<{ activities: ScalingActivitySummary[] }>(`${groupPath(name)}/activities`))
      .activities,

  listPolicies: async (name: string): Promise<ScalingPolicySummary[]> =>
    (await request<{ policies: ScalingPolicySummary[] }>(`${groupPath(name)}/policies`)).policies,

  createPolicy: async (name: string, input: ScalingPolicyInput): Promise<ScalingPolicySummary> =>
    (
      await request<{ policy: ScalingPolicySummary }>(`${groupPath(name)}/policies`, {
        method: 'POST',
        body: input,
      })
    ).policy,

  listLaunchTemplates: async (): Promise<LaunchTemplateOption[]> =>
    (
      await request<{ launchTemplates: LaunchTemplateOption[] }>(
        `${OPTIONS_API_PATH}/launch-templates`,
      )
    ).launchTemplates,

  listLaunchTemplateVersions: async (
    launchTemplateId: string,
  ): Promise<LaunchTemplateVersionSummary[]> =>
    (
      await request<{ versions: LaunchTemplateVersionSummary[] }>(
        `${OPTIONS_API_PATH}/launch-templates/${encodeURIComponent(launchTemplateId)}/versions`,
      )
    ).versions,

  listTargetGroups: async (): Promise<TargetGroupOption[]> =>
    (await request<{ targetGroups: TargetGroupOption[] }>(`${OPTIONS_API_PATH}/target-groups`))
      .targetGroups,

  updatePolicy: async (
    name: string,
    policyName: string,
    changes: ScalingPolicyChanges,
  ): Promise<ScalingPolicySummary> =>
    (
      await request<{ policy: ScalingPolicySummary }>(policyPath(name, policyName), {
        method: 'PATCH',
        body: changes,
      })
    ).policy,

  setPolicyEnabled: (name: string, policyName: string, enabled: boolean): Promise<void> =>
    request<void>(`${policyPath(name, policyName)}/enabled`, { method: 'PUT', body: { enabled } }),

  executePolicy: (name: string, policyName: string, input: ExecutePolicyInput): Promise<void> =>
    request<void>(`${policyPath(name, policyName)}/execute`, { method: 'POST', body: input }),

  getForecast: async (name: string, policyName: string): Promise<PolicyForecast> =>
    (await request<{ forecast: PolicyForecast }>(`${policyPath(name, policyName)}/forecast`))
      .forecast,

  deletePolicy: (name: string, policyName: string): Promise<void> =>
    request<void>(policyPath(name, policyName), { method: 'DELETE' }),

  listAlarms: async (): Promise<ScalingAlarmOption[]> =>
    (await request<{ alarms: ScalingAlarmOption[] }>(`${OPTIONS_API_PATH}/alarms`)).alarms,

  listScheduledActions: async (name: string): Promise<ScheduledActionSummary[]> =>
    (
      await request<{ scheduledActions: ScheduledActionSummary[] }>(
        `${groupPath(name)}/scheduled-actions`,
      )
    ).scheduledActions,

  createScheduledAction: (name: string, input: ScheduledActionInput): Promise<void> =>
    request<void>(`${groupPath(name)}/scheduled-actions`, { method: 'POST', body: input }),

  updateScheduledAction: (
    name: string,
    actionName: string,
    changes: ScheduledActionChanges,
  ): Promise<void> =>
    request<void>(scheduledActionPath(name, actionName), { method: 'PATCH', body: changes }),

  deleteScheduledAction: (name: string, actionName: string): Promise<void> =>
    request<void>(scheduledActionPath(name, actionName), { method: 'DELETE' }),

  updateSettings: (name: string, input: GroupSettingsInput): Promise<void> =>
    request<void>(`${groupPath(name)}/settings`, { method: 'PUT', body: input }),

  changeSuspendedProcesses: (name: string, changes: SuspendedProcessChanges): Promise<void> =>
    request<void>(`${groupPath(name)}/suspended-processes`, { method: 'PATCH', body: changes }),

  setTags: (name: string, tags: AutoScalingGroupTag[]): Promise<void> =>
    request<void>(`${groupPath(name)}/tags`, { method: 'PUT', body: { tags } }),

  setGroupMetrics: (name: string, enabled: boolean): Promise<void> =>
    request<void>(`${groupPath(name)}/group-metrics`, { method: 'PUT', body: { enabled } }),

  getMetrics: async (name: string, window: MetricTimeWindow): Promise<MetricSeries[]> =>
    (
      await request<{ metrics: MetricSeries[] }>(
        `${groupPath(name)}/metrics?${metricsQueryString(window)}`,
      )
    ).metrics,

  listNotifications: async (name: string): Promise<GroupNotification[]> =>
    (await request<{ notifications: GroupNotification[] }>(`${groupPath(name)}/notifications`))
      .notifications,

  createNotification: (name: string, input: GroupNotification): Promise<unknown> =>
    request(`${groupPath(name)}/notifications`, { method: 'POST', body: input }),

  updateNotification: (name: string, changes: NotificationChanges): Promise<void> =>
    request<void>(`${groupPath(name)}/notifications`, { method: 'PATCH', body: changes }),

  deleteNotification: (name: string, topicArn: string): Promise<void> =>
    request<void>(
      `${groupPath(name)}/notifications?${new URLSearchParams({ topicArn }).toString()}`,
      { method: 'DELETE' },
    ),

  listTopics: async (): Promise<NotificationTopicOption[]> =>
    (await request<{ topics: NotificationTopicOption[] }>(`${OPTIONS_API_PATH}/topics`)).topics,

  /** Raises the desired capacity of the group by the number of instances. */
  attachInstances: (name: string, instanceIds: string[]): Promise<void> =>
    request<void>(`${groupPath(name)}/instances/attach`, { method: 'POST', body: { instanceIds } }),

  detachInstances: (name: string, input: LeavingInstancesInput): Promise<void> =>
    request<void>(`${groupPath(name)}/instances/detach`, { method: 'POST', body: input }),

  enterStandby: (name: string, input: LeavingInstancesInput): Promise<void> =>
    request<void>(`${groupPath(name)}/instances/enter-standby`, { method: 'POST', body: input }),

  exitStandby: (name: string, instanceIds: string[]): Promise<void> =>
    request<void>(`${groupPath(name)}/instances/exit-standby`, {
      method: 'POST',
      body: { instanceIds },
    }),

  setScaleInProtection: (
    name: string,
    instanceIds: string[],
    isProtected: boolean,
  ): Promise<void> =>
    request<void>(`${groupPath(name)}/instances/scale-in-protection`, {
      method: 'PUT',
      body: { instanceIds, protected: isProtected },
    }),

  listInstanceRefreshes: async (name: string): Promise<InstanceRefreshSummary[]> =>
    (
      await request<{ instanceRefreshes: InstanceRefreshSummary[] }>(
        `${groupPath(name)}/instance-refreshes`,
      )
    ).instanceRefreshes,

  startInstanceRefresh: (name: string, input: StartInstanceRefreshInput): Promise<unknown> =>
    request(`${groupPath(name)}/instance-refreshes`, { method: 'POST', body: input }),

  cancelInstanceRefresh: (name: string): Promise<void> =>
    request<void>(`${groupPath(name)}/instance-refreshes/cancel`, { method: 'POST' }),

  rollBackInstanceRefresh: (name: string): Promise<void> =>
    request<void>(`${groupPath(name)}/instance-refreshes/rollback`, { method: 'POST' }),

  listLifecycleHooks: async (name: string): Promise<LifecycleHookSummary[]> =>
    (
      await request<{ lifecycleHooks: LifecycleHookSummary[] }>(
        `${groupPath(name)}/lifecycle-hooks`,
      )
    ).lifecycleHooks,

  createLifecycleHook: (name: string, input: LifecycleHookInput): Promise<void> =>
    request<void>(`${groupPath(name)}/lifecycle-hooks`, { method: 'POST', body: input }),

  updateLifecycleHook: (
    name: string,
    hookName: string,
    changes: LifecycleHookChanges,
  ): Promise<void> =>
    request<void>(lifecycleHookPath(name, hookName), { method: 'PATCH', body: changes }),

  deleteLifecycleHook: (name: string, hookName: string): Promise<void> =>
    request<void>(lifecycleHookPath(name, hookName), { method: 'DELETE' }),

  /** null for a group without a warm pool. */
  getWarmPool: async (name: string): Promise<WarmPoolSummary | null> =>
    (await request<{ warmPool: WarmPoolSummary | null }>(`${groupPath(name)}/warm-pool`)).warmPool,

  createWarmPool: (name: string, input: WarmPoolInput): Promise<unknown> =>
    request(`${groupPath(name)}/warm-pool`, { method: 'POST', body: input }),

  updateWarmPool: (name: string, changes: WarmPoolChanges): Promise<void> =>
    request<void>(`${groupPath(name)}/warm-pool`, { method: 'PATCH', body: changes }),

  deleteWarmPool: (name: string): Promise<void> =>
    request<void>(`${groupPath(name)}/warm-pool`, { method: 'DELETE' }),
};
