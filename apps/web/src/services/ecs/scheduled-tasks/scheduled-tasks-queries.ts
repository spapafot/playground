import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { queryKeys } from '../../../api/queries';
import { eventbridgeApi } from '../../eventbridge/eventbridge-api';
import { eventbridgeKeys } from '../../eventbridge/eventbridge-queries';
import { clusterApiPath } from '../clusters/clusters-api';
import { clustersQueryKeys } from '../clusters/clusters-queries';
import type {
  CreateScheduledTaskInput,
  ScheduledTask,
  ScheduledTaskInput,
} from './scheduled-tasks-types';

/** Schedules run on the default event bus only. */
export const SCHEDULE_BUS_NAME = 'default';

function scheduledTasksPath(cluster: string): string {
  return `${clusterApiPath(cluster)}/scheduled-tasks`;
}

function scheduledTaskPath(cluster: string, ruleName: string): string {
  return `${scheduledTasksPath(cluster)}/${encodeURIComponent(ruleName)}`;
}

function scheduledTasksKey(cluster: string) {
  return [...clustersQueryKeys.cluster(cluster), 'scheduled-tasks'] as const;
}

export function useScheduledTasks(cluster: string): UseQueryResult<ScheduledTask[], ApiError> {
  return useQuery<ScheduledTask[], ApiError>({
    queryKey: [...scheduledTasksKey(cluster), 'list'],
    queryFn: async () =>
      (await request<{ scheduledTasks: ScheduledTask[] }>(scheduledTasksPath(cluster)))
        .scheduledTasks,
  });
}

export function useScheduledTask(
  cluster: string,
  ruleName: string,
): UseQueryResult<ScheduledTask, ApiError> {
  return useQuery<ScheduledTask, ApiError>({
    queryKey: [...scheduledTasksKey(cluster), 'rule', ruleName],
    queryFn: async () =>
      (await request<{ scheduledTask: ScheduledTask }>(scheduledTaskPath(cluster, ruleName)))
        .scheduledTask,
  });
}

/** A scheduled task is an EventBridge rule, so the EventBridge pages and count change with it. */
async function refreshScheduledTasks(queryClient: QueryClient, cluster: string): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: scheduledTasksKey(cluster) }),
    queryClient.invalidateQueries({ queryKey: eventbridgeKeys.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}

function useScheduledTaskMutation<Variables>(
  cluster: string,
  mutationFn: (variables: Variables) => Promise<unknown>,
): UseMutationResult<void, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, Variables>({
    mutationFn: async (variables) => {
      await mutationFn(variables);
    },
    onSuccess: () => refreshScheduledTasks(queryClient, cluster),
  });
}

export function useCreateScheduledTask(
  cluster: string,
): UseMutationResult<void, ApiError, CreateScheduledTaskInput> {
  return useScheduledTaskMutation(cluster, (input) =>
    request<unknown>(scheduledTasksPath(cluster), { method: 'POST', body: input }),
  );
}

export function useUpdateScheduledTask(
  cluster: string,
  ruleName: string,
): UseMutationResult<void, ApiError, ScheduledTaskInput> {
  return useScheduledTaskMutation(cluster, (input) =>
    request<unknown>(scheduledTaskPath(cluster, ruleName), { method: 'PUT', body: input }),
  );
}

export function useDeleteScheduledTask(cluster: string): UseMutationResult<void, ApiError, string> {
  return useScheduledTaskMutation(cluster, (ruleName) =>
    eventbridgeApi.deleteRule(SCHEDULE_BUS_NAME, ruleName),
  );
}

export function useSetScheduledTaskState(
  cluster: string,
): UseMutationResult<void, ApiError, Pick<ScheduledTask, 'ruleName' | 'state'>> {
  return useScheduledTaskMutation(cluster, ({ ruleName, state }) =>
    state === 'ENABLED'
      ? eventbridgeApi.enableRule(SCHEDULE_BUS_NAME, ruleName)
      : eventbridgeApi.disableRule(SCHEDULE_BUS_NAME, ruleName),
  );
}
