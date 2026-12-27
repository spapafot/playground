import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { MetricSeries } from '../../../components/MetricChart';
import {
  metricTimeWindow,
  type MetricTimeRangeId,
  type MetricTimeWindow,
} from '../../../components/metric-time-range';
import { ec2QueryKeys, invalidateEc2Areas, type Ec2QueryArea } from '../ec2-query-keys';
import { tagsApi } from '../shared/tags-api';
import { isSettling, TRANSITION_POLL_INTERVAL_MS } from './instance-rules';
import { instancesApi } from './instances-api';
import type {
  ConsoleOutput,
  InstanceBlockDevice,
  InstanceDetail,
  InstanceProfileOption,
  InstanceSecurityGroupRule,
  InstanceStateAction,
  InstanceSummary,
  InstanceUserData,
  PasswordData,
  VolumeMetrics,
} from './instances-types';

const NAME_TAG_KEY = 'Name';

/** Every instance query sits under ['ec2', 'instances'], so one invalidation refreshes all. */
export const instanceQueryKeys = {
  list: ec2QueryKeys.area('instances'),
  detail: (instanceId: string) => ec2QueryKeys.resource('instances', instanceId),
  userData: (instanceId: string) => [...instanceQueryKeys.detail(instanceId), 'user-data'] as const,
  consoleOutput: (instanceId: string) =>
    [...instanceQueryKeys.detail(instanceId), 'console-output'] as const,
  screenshot: (instanceId: string) =>
    [...instanceQueryKeys.detail(instanceId), 'screenshot'] as const,
  securityGroupRules: (instanceId: string) =>
    [...instanceQueryKeys.detail(instanceId), 'security-group-rules'] as const,
  blockDevices: (instanceId: string) =>
    [...instanceQueryKeys.detail(instanceId), 'block-devices'] as const,
  passwordData: (instanceId: string) =>
    [...instanceQueryKeys.detail(instanceId), 'password-data'] as const,
  metrics: (instanceId: string, range: MetricTimeRangeId) =>
    [...instanceQueryKeys.detail(instanceId), 'metrics', range] as const,
  volumeMetrics: (instanceId: string, range: MetricTimeRangeId) =>
    [...instanceQueryKeys.detail(instanceId), 'volume-metrics', range] as const,
  instanceProfiles: [...ec2QueryKeys.area('instances'), 'instance-profiles'] as const,
};

/** Terminating removes network interfaces and Playground deletes the root volumes. */
const TERMINATE_AREAS: readonly Ec2QueryArea[] = [
  'instances',
  'volumes',
  'network-interfaces',
  'elastic-ips',
];
const INSTANCE_AREAS: readonly Ec2QueryArea[] = ['instances'];

/** Reads the list again while an instance settles, or while one is as `isAwaited` says. */
export function useInstances(
  isAwaited: (instance: InstanceSummary) => boolean = isSettling,
): UseQueryResult<InstanceSummary[], ApiError> {
  return useQuery<InstanceSummary[], ApiError>({
    queryKey: instanceQueryKeys.list,
    queryFn: instancesApi.listInstances,
    refetchInterval: (query) =>
      query.state.data?.some((instance) => isSettling(instance) || isAwaited(instance))
        ? TRANSITION_POLL_INTERVAL_MS
        : false,
  });
}

export function useInstance(instanceId: string): UseQueryResult<InstanceDetail, ApiError> {
  return useQuery<InstanceDetail, ApiError>({
    queryKey: instanceQueryKeys.detail(instanceId),
    queryFn: () => instancesApi.getInstance(instanceId),
    refetchInterval: (query) => {
      const instance = query.state.data;
      const metadataPending = instance?.metadataOptions?.state === 'pending';
      const monitoringPending =
        instance?.monitoring === 'pending' || instance?.monitoring === 'disabling';
      return instance && (isSettling(instance) || metadataPending || monitoringPending)
        ? TRANSITION_POLL_INTERVAL_MS
        : false;
    },
  });
}

export function useInstanceUserData(
  instanceId: string,
): UseQueryResult<InstanceUserData, ApiError> {
  return useQuery<InstanceUserData, ApiError>({
    queryKey: instanceQueryKeys.userData(instanceId),
    queryFn: () => instancesApi.getUserData(instanceId),
  });
}

export function useInstanceProfiles(): UseQueryResult<InstanceProfileOption[], ApiError> {
  return useQuery<InstanceProfileOption[], ApiError>({
    queryKey: instanceQueryKeys.instanceProfiles,
    queryFn: instancesApi.listInstanceProfiles,
  });
}

export function useConsoleOutput(instanceId: string): UseQueryResult<ConsoleOutput, ApiError> {
  return useQuery<ConsoleOutput, ApiError>({
    queryKey: instanceQueryKeys.consoleOutput(instanceId),
    queryFn: () => instancesApi.getConsoleOutput(instanceId),
  });
}

export function useScreenshot(instanceId: string): UseQueryResult<string, ApiError> {
  return useQuery<string, ApiError>({
    queryKey: instanceQueryKeys.screenshot(instanceId),
    queryFn: () => instancesApi.getScreenshot(instanceId),
  });
}

export function useInstanceSecurityGroupRules(
  instanceId: string,
): UseQueryResult<InstanceSecurityGroupRule[], ApiError> {
  return useQuery<InstanceSecurityGroupRule[], ApiError>({
    queryKey: instanceQueryKeys.securityGroupRules(instanceId),
    queryFn: () => instancesApi.listSecurityGroupRules(instanceId),
  });
}

export function useInstanceBlockDevices(
  instanceId: string,
): UseQueryResult<InstanceBlockDevice[], ApiError> {
  return useQuery<InstanceBlockDevice[], ApiError>({
    queryKey: instanceQueryKeys.blockDevices(instanceId),
    queryFn: () => instancesApi.listBlockDevices(instanceId),
  });
}

export function usePasswordData(instanceId: string): UseQueryResult<PasswordData, ApiError> {
  return useQuery<PasswordData, ApiError>({
    queryKey: instanceQueryKeys.passwordData(instanceId),
    queryFn: () => instancesApi.getPasswordData(instanceId),
  });
}

export interface InstanceMetrics {
  /** The window the metrics were read for, so the graphs' time axis matches the data. */
  window: MetricTimeWindow;
  metrics: MetricSeries[];
}

/** The Monitoring tab's metrics; the window ends at the moment of each fetch. */
export function useInstanceMetrics(
  instanceId: string,
  range: MetricTimeRangeId,
): UseQueryResult<InstanceMetrics, ApiError> {
  return useQuery<InstanceMetrics, ApiError>({
    queryKey: instanceQueryKeys.metrics(instanceId, range),
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, metrics: await instancesApi.getInstanceMetrics(instanceId, window) };
    },
  });
}

export interface InstanceVolumeMetrics {
  window: MetricTimeWindow;
  volumes: VolumeMetrics[];
}

/** The Storage tab's volume metrics; the window ends at the moment of each fetch. */
export function useVolumeMetrics(
  instanceId: string,
  range: MetricTimeRangeId,
): UseQueryResult<InstanceVolumeMetrics, ApiError> {
  return useQuery<InstanceVolumeMetrics, ApiError>({
    queryKey: instanceQueryKeys.volumeMetrics(instanceId, range),
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, volumes: await instancesApi.getVolumeMetrics(instanceId, window) };
    },
  });
}

export interface StateChangeInput {
  action: InstanceStateAction;
  instanceIds: readonly string[];
}

export function useChangeInstanceState(): UseMutationResult<void, ApiError, StateChangeInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, StateChangeInput>({
    mutationFn: ({ action, instanceIds }) => instancesApi.changeState(action, instanceIds),
    onSettled: (_result, _error, { action }) =>
      invalidateEc2Areas(queryClient, action === 'terminate' ? TERMINATE_AREAS : INSTANCE_AREAS),
  });
}

/**
 * One attribute change of one instance, for the Actions modals. Pass the other areas whose
 * data the change shows up in, for example network interfaces for security groups.
 */
export function useUpdateInstance<Variables>(
  mutationFn: (variables: Variables) => Promise<void>,
  areas: readonly Ec2QueryArea[] = INSTANCE_AREAS,
): UseMutationResult<void, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, Variables>({
    mutationFn,
    // Also after a failure: the dialog has to start from the current values when it opens again
    onSettled: () => invalidateEc2Areas(queryClient, areas),
  });
}

export interface RenameInput {
  instance: Pick<InstanceSummary, 'instanceId' | 'tags'>;
  name: string;
}

/** The Name cell: writes the whole tag set with the Name tag replaced, or removed when empty. */
export function useRenameInstance(): UseMutationResult<void, ApiError, RenameInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, RenameInput>({
    mutationFn: ({ instance, name }) => {
      const otherTags = instance.tags.filter((tag) => tag.key !== NAME_TAG_KEY);
      const trimmed = name.trim();
      const tags = trimmed ? [...otherTags, { key: NAME_TAG_KEY, value: trimmed }] : otherTags;
      return tagsApi.setTags(instance.instanceId, tags, instance.tags);
    },
    onSuccess: (_result, { instance }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ec2QueryKeys.tags(instance.instanceId) }),
        invalidateEc2Areas(queryClient, INSTANCE_AREAS),
      ]),
  });
}
