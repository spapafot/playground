import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import type { MetricsResult } from '../components/MetricsContainer';
import { ec2QueryKeys, invalidateEc2Areas, type Ec2QueryArea } from '../ec2-query-keys';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import type {
  AutoScalingGroupSummary,
  CreateAutoScalingGroupInput,
  GroupNotification,
  GroupSizeChanges,
  InstanceRefreshSummary,
  LaunchTemplateOption,
  LaunchTemplateVersionSummary,
  LifecycleHookSummary,
  NotificationTopicOption,
  ScalingActivitySummary,
  ScalingAlarmOption,
  PolicyForecast,
  ScalingPolicySummary,
  ScheduledActionSummary,
  TargetGroupOption,
  WarmPoolSummary,
} from './auto-scaling-groups-types';

/** The emulator settles a capacity change in under a second, so poll about once a second. */
export const POLL_INTERVAL_MS = 1000;

const AREA = 'auto-scaling-groups';
const TRANSITIONAL_LIFECYCLE_PREFIXES = ['Pending', 'Terminating'];
const STANDBY_STATE = 'Standby';
const TRANSITIONAL_EC2_STATES = new Set(['pending', 'shutting-down', 'stopping']);
/** Pending, InProgress, Cancelling, RollbackInProgress, Baking: the refresh still changes. */
const FINISHED_REFRESH_STATUSES = new Set([
  'Successful',
  'Failed',
  'Cancelled',
  'RollbackFailed',
  'RollbackSuccessful',
]);
const WARMED_STATE_PREFIX = 'Warmed:';
const WARMED_PENDING_PREFIX = 'Warmed:Pending';
const WARMED_TERMINATING_PREFIX = 'Warmed:Terminating';
/** The alarms of the policies show up in CloudWatch. */
const CLOUDWATCH_QUERY_KEY = ['cloudwatch'] as const;
/** Launching and terminating change instances and leave or remove root volumes. */
const AREAS_CHANGED_BY_CAPACITY: readonly Ec2QueryArea[] = [AREA, 'instances', 'volumes'];

// Group names are free text, so they sit under their own segment where no name can collide
// with the list or the option keys
const GROUP_SEGMENT = 'group';
const GROUP_NAME_INDEX = 3;

export const autoScalingGroupQueryKeys = {
  list: [...ec2QueryKeys.area(AREA), 'list'] as const,
  detail: (name: string) => [...ec2QueryKeys.area(AREA), GROUP_SEGMENT, name] as const,
  activities: (name: string) =>
    [...ec2QueryKeys.area(AREA), GROUP_SEGMENT, name, 'activities'] as const,
  policies: (name: string) =>
    [...ec2QueryKeys.area(AREA), GROUP_SEGMENT, name, 'policies'] as const,
  /** The part of a group that a tab reads, for example 'scheduled-actions'. */
  part: (name: string, part: string) =>
    [...ec2QueryKeys.area(AREA), GROUP_SEGMENT, name, part] as const,
  metrics: (name: string, range: MetricTimeRangeId) =>
    [...ec2QueryKeys.area(AREA), GROUP_SEGMENT, name, 'metrics', range] as const,
  alarms: [...ec2QueryKeys.area(AREA), 'options', 'alarms'] as const,
  topics: [...ec2QueryKeys.area(AREA), 'options', 'topics'] as const,
  launchTemplates: [...ec2QueryKeys.area(AREA), 'options', 'launch-templates'] as const,
  launchTemplateVersions: (launchTemplateId: string) =>
    [...ec2QueryKeys.area(AREA), 'options', 'launch-templates', launchTemplateId] as const,
  targetGroups: [...ec2QueryKeys.area(AREA), 'options', 'target-groups'] as const,
};

/** A group whose instances are still launching or terminating, so its views keep polling. */
export function isGroupUpdating(group: AutoScalingGroupSummary): boolean {
  if (group.status) return true;
  // An instance in standby stays in the group without counting towards its capacity
  const counted = group.instances.filter(({ lifecycleState }) => lifecycleState !== STANDBY_STATE);
  if (counted.length !== group.desiredCapacity) return true;
  return group.instances.some(
    (instance) =>
      TRANSITIONAL_LIFECYCLE_PREFIXES.some((prefix) =>
        (instance.lifecycleState ?? '').startsWith(prefix),
      ) || TRANSITIONAL_EC2_STATES.has(instance.ec2State ?? ''),
  );
}

export function useAutoScalingGroups(): UseQueryResult<AutoScalingGroupSummary[], ApiError> {
  return useQuery<AutoScalingGroupSummary[], ApiError>({
    queryKey: autoScalingGroupQueryKeys.list,
    queryFn: autoScalingGroupsApi.listGroups,
    refetchInterval: (query) =>
      query.state.data?.some(isGroupUpdating) ? POLL_INTERVAL_MS : false,
  });
}

export function useAutoScalingGroup(
  name: string,
): UseQueryResult<AutoScalingGroupSummary, ApiError> {
  return useQuery<AutoScalingGroupSummary, ApiError>({
    queryKey: autoScalingGroupQueryKeys.detail(name),
    queryFn: () => autoScalingGroupsApi.getGroup(name),
    refetchInterval: (query) =>
      query.state.data && isGroupUpdating(query.state.data) ? POLL_INTERVAL_MS : false,
  });
}

/** Polls with the group, because each launch and termination adds an activity. */
export function useScalingActivities(
  name: string,
  isUpdating: boolean,
): UseQueryResult<ScalingActivitySummary[], ApiError> {
  return useQuery<ScalingActivitySummary[], ApiError>({
    queryKey: autoScalingGroupQueryKeys.activities(name),
    queryFn: () => autoScalingGroupsApi.listActivities(name),
    refetchInterval: isUpdating ? POLL_INTERVAL_MS : false,
  });
}

export function useScalingPolicies(name: string): UseQueryResult<ScalingPolicySummary[], ApiError> {
  return useQuery<ScalingPolicySummary[], ApiError>({
    queryKey: autoScalingGroupQueryKeys.policies(name),
    queryFn: () => autoScalingGroupsApi.listPolicies(name),
  });
}

/** The key sits below the policies, so a changed policy gets a new forecast. */
export function usePolicyForecast(
  name: string,
  policyName: string,
  enabled: boolean,
): UseQueryResult<PolicyForecast, ApiError> {
  return useQuery<PolicyForecast, ApiError>({
    queryKey: [...autoScalingGroupQueryKeys.policies(name), policyName, 'forecast'],
    queryFn: () => autoScalingGroupsApi.getForecast(name, policyName),
    enabled,
  });
}

export function useLaunchTemplateOptions(): UseQueryResult<LaunchTemplateOption[], ApiError> {
  return useQuery<LaunchTemplateOption[], ApiError>({
    queryKey: autoScalingGroupQueryKeys.launchTemplates,
    queryFn: autoScalingGroupsApi.listLaunchTemplates,
  });
}

export function useLaunchTemplateVersions(
  launchTemplateId: string | null,
): UseQueryResult<LaunchTemplateVersionSummary[], ApiError> {
  return useQuery<LaunchTemplateVersionSummary[], ApiError>({
    queryKey: autoScalingGroupQueryKeys.launchTemplateVersions(launchTemplateId ?? ''),
    queryFn: () => autoScalingGroupsApi.listLaunchTemplateVersions(launchTemplateId ?? ''),
    enabled: launchTemplateId !== null,
  });
}

export function useTargetGroupOptions(): UseQueryResult<TargetGroupOption[], ApiError> {
  return useQuery<TargetGroupOption[], ApiError>({
    queryKey: autoScalingGroupQueryKeys.targetGroups,
    queryFn: autoScalingGroupsApi.listTargetGroups,
  });
}

export function useCreateAutoScalingGroup(): UseMutationResult<
  AutoScalingGroupSummary,
  ApiError,
  CreateAutoScalingGroupInput
> {
  const queryClient = useQueryClient();
  return useMutation<AutoScalingGroupSummary, ApiError, CreateAutoScalingGroupInput>({
    mutationFn: autoScalingGroupsApi.createGroup,
    // The group registers its instances in the target groups it attaches
    onSuccess: () =>
      invalidateEc2Areas(queryClient, [...AREAS_CHANGED_BY_CAPACITY, 'target-groups']),
  });
}

export function useUpdateGroupSize(
  name: string,
): UseMutationResult<void, ApiError, GroupSizeChanges> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, GroupSizeChanges>({
    mutationFn: (changes) => autoScalingGroupsApi.updateGroupSize(name, changes),
    onSuccess: () => invalidateEc2Areas(queryClient, AREAS_CHANGED_BY_CAPACITY),
  });
}

/**
 * Refreshes the other areas and the list, but not the deleted group's own queries: its page may
 * still be open, and a refetch would answer 404 before it navigates away.
 */
export function useDeleteAutoScalingGroup(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: autoScalingGroupsApi.deleteGroup,
    onSuccess: async (_result, name) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ec2QueryKeys.area(AREA),
          predicate: (query) =>
            query.queryKey[2] !== GROUP_SEGMENT || query.queryKey[GROUP_NAME_INDEX] !== name,
        }),
        // Also refreshes the dashboard counts
        invalidateEc2Areas(queryClient, ['instances', 'volumes', 'target-groups']),
      ]);
    },
  });
}

export function useScalingAlarms(): UseQueryResult<ScalingAlarmOption[], ApiError> {
  return useQuery<ScalingAlarmOption[], ApiError>({
    queryKey: autoScalingGroupQueryKeys.alarms,
    queryFn: autoScalingGroupsApi.listAlarms,
  });
}

export function useScheduledActions(
  name: string,
): UseQueryResult<ScheduledActionSummary[], ApiError> {
  return useQuery<ScheduledActionSummary[], ApiError>({
    queryKey: autoScalingGroupQueryKeys.part(name, 'scheduled-actions'),
    queryFn: () => autoScalingGroupsApi.listScheduledActions(name),
  });
}

export function useGroupNotifications(name: string): UseQueryResult<GroupNotification[], ApiError> {
  return useQuery<GroupNotification[], ApiError>({
    queryKey: autoScalingGroupQueryKeys.part(name, 'notifications'),
    queryFn: () => autoScalingGroupsApi.listNotifications(name),
  });
}

export function useNotificationTopics(): UseQueryResult<NotificationTopicOption[], ApiError> {
  return useQuery<NotificationTopicOption[], ApiError>({
    queryKey: autoScalingGroupQueryKeys.topics,
    queryFn: autoScalingGroupsApi.listTopics,
  });
}

/** The window ends at the moment of each fetch. */
export function useGroupMetrics(
  name: string,
  range: MetricTimeRangeId,
): UseQueryResult<MetricsResult, ApiError> {
  return useQuery<MetricsResult, ApiError>({
    queryKey: autoScalingGroupQueryKeys.metrics(name, range),
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, metrics: await autoScalingGroupsApi.getMetrics(name, window) };
    },
  });
}

export function isRefreshActive(refresh: InstanceRefreshSummary): boolean {
  return !FINISHED_REFRESH_STATUSES.has(refresh.status ?? '');
}

export function useInstanceRefreshes(
  name: string,
): UseQueryResult<InstanceRefreshSummary[], ApiError> {
  return useQuery<InstanceRefreshSummary[], ApiError>({
    queryKey: autoScalingGroupQueryKeys.part(name, 'instance-refreshes'),
    queryFn: () => autoScalingGroupsApi.listInstanceRefreshes(name),
    refetchInterval: (query) =>
      query.state.data?.some(isRefreshActive) ? POLL_INTERVAL_MS : false,
  });
}

export function useLifecycleHooks(name: string): UseQueryResult<LifecycleHookSummary[], ApiError> {
  return useQuery<LifecycleHookSummary[], ApiError>({
    queryKey: autoScalingGroupQueryKeys.part(name, 'lifecycle-hooks'),
    queryFn: () => autoScalingGroupsApi.listLifecycleHooks(name),
  });
}

/** A pool that is going away, or whose instances still start or stop. */
export function isWarmPoolUpdating(warmPool: WarmPoolSummary): boolean {
  return (
    warmPool.status !== null ||
    warmPool.instances.length < warmPool.minSize ||
    warmPool.instances.some(({ lifecycleState }) => {
      const state = lifecycleState ?? '';
      return (
        !state.startsWith(WARMED_STATE_PREFIX) ||
        state.startsWith(WARMED_PENDING_PREFIX) ||
        state.startsWith(WARMED_TERMINATING_PREFIX)
      );
    })
  );
}

export function useWarmPool(name: string): UseQueryResult<WarmPoolSummary | null, ApiError> {
  return useQuery<WarmPoolSummary | null, ApiError>({
    queryKey: autoScalingGroupQueryKeys.part(name, 'warm-pool'),
    queryFn: () => autoScalingGroupsApi.getWarmPool(name),
    refetchInterval: (query) =>
      query.state.data && isWarmPoolUpdating(query.state.data) ? POLL_INTERVAL_MS : false,
  });
}

/**
 * One change of a group. Almost every one can launch or terminate instances, now or through a
 * policy, so it refreshes all the areas a capacity change shows up in.
 */
export function useGroupMutation<Input = void, Result = void>(
  change: (input: Input) => Promise<Result>,
): UseMutationResult<Result, ApiError, Input> {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      invalidateEc2Areas(queryClient, [...AREAS_CHANGED_BY_CAPACITY, 'target-groups']),
      queryClient.invalidateQueries({ queryKey: CLOUDWATCH_QUERY_KEY }),
    ]);
  return useMutation<Result, ApiError, Input>({
    mutationFn: change,
    onSuccess: refresh,
    // A change of several calls can fail halfway. Not awaited, so the error shows at once
    onError: () => void refresh(),
  });
}
