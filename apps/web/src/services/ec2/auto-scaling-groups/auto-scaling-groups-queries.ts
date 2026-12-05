import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys, invalidateEc2Areas, type Ec2QueryArea } from '../ec2-query-keys';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import type {
  AutoScalingGroupSummary,
  CreateAutoScalingGroupInput,
  GroupSizeInput,
  LaunchTemplateOption,
  LaunchTemplateVersionSummary,
  ScalingActivitySummary,
  ScalingPolicySummary,
  TargetGroupOption,
  TargetTrackingPolicyInput,
} from './auto-scaling-groups-types';

/** The emulator settles a capacity change in under a second, so poll about once a second. */
export const POLL_INTERVAL_MS = 1000;

const AREA = 'auto-scaling-groups';
const TRANSITIONAL_LIFECYCLE_PREFIXES = ['Pending', 'Terminating'];
const TRANSITIONAL_EC2_STATES = new Set(['pending', 'shutting-down', 'stopping']);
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
  launchTemplates: [...ec2QueryKeys.area(AREA), 'options', 'launch-templates'] as const,
  launchTemplateVersions: (launchTemplateId: string) =>
    [...ec2QueryKeys.area(AREA), 'options', 'launch-templates', launchTemplateId] as const,
  targetGroups: [...ec2QueryKeys.area(AREA), 'options', 'target-groups'] as const,
};

/** A group whose instances are still launching or terminating, so its views keep polling. */
export function isGroupUpdating(group: AutoScalingGroupSummary): boolean {
  if (group.status) return true;
  if (group.instances.length !== group.desiredCapacity) return true;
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
): UseMutationResult<void, ApiError, GroupSizeInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, GroupSizeInput>({
    mutationFn: (size) => autoScalingGroupsApi.updateGroupSize(name, size),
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

export function useCreateScalingPolicy(
  name: string,
): UseMutationResult<ScalingPolicySummary, ApiError, TargetTrackingPolicyInput> {
  const queryClient = useQueryClient();
  return useMutation<ScalingPolicySummary, ApiError, TargetTrackingPolicyInput>({
    mutationFn: (input) => autoScalingGroupsApi.createPolicy(name, input),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: autoScalingGroupQueryKeys.policies(name) }),
  });
}
