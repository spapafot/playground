import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ApiError } from '../../../api/client';
import { queryKeys } from '../../../api/queries';
import { alarmsApi } from './alarms-api';
import type {
  AlarmHistoryEntry,
  AlarmSummary,
  CreateAlarmInput,
  SnsTopicOption,
} from './alarms-types';

/**
 * Alarms change state on their own (the emulator evaluates them every few hundred
 * milliseconds), so the list behind the side nav counters is refreshed on an interval.
 */
const ALARMS_REFRESH_INTERVAL_MS = 10_000;

export const alarmsQueryKeys = {
  alarms: ['cloudwatch', 'alarms'] as const,
  alarm: (name: string) => ['cloudwatch', 'alarms', name] as const,
  history: (name: string) => ['cloudwatch', 'alarms', name, 'history'] as const,
  snsTopics: ['cloudwatch', 'sns-topics'] as const,
};

export interface AlarmBatchResult {
  succeededNames: string[];
  failures: { name: string; error: ApiError }[];
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  return new ApiError(0, 'UNKNOWN_ERROR', error instanceof Error ? error.message : String(error));
}

/** Runs the action for each alarm in turn and reports which ones failed instead of stopping. */
async function runForEach(
  names: readonly string[],
  action: (name: string) => Promise<void>,
): Promise<AlarmBatchResult> {
  const result: AlarmBatchResult = { succeededNames: [], failures: [] };
  for (const name of names) {
    try {
      await action(name);
      result.succeededNames.push(name);
    } catch (error) {
      result.failures.push({ name, error: toApiError(error) });
    }
  }
  return result;
}

async function invalidateAlarms(queryClient: QueryClient): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: alarmsQueryKeys.alarms });
}

export function useAlarms(): UseQueryResult<AlarmSummary[], ApiError> {
  return useQuery<AlarmSummary[], ApiError>({
    queryKey: alarmsQueryKeys.alarms,
    queryFn: alarmsApi.listAlarms,
    refetchInterval: ALARMS_REFRESH_INTERVAL_MS,
  });
}

export function useAlarm(name: string): UseQueryResult<AlarmSummary, ApiError> {
  return useQuery<AlarmSummary, ApiError>({
    queryKey: alarmsQueryKeys.alarm(name),
    queryFn: () => alarmsApi.getAlarm(name),
    refetchInterval: ALARMS_REFRESH_INTERVAL_MS,
  });
}

export function useAlarmHistory(name: string): UseQueryResult<AlarmHistoryEntry[], ApiError> {
  return useQuery<AlarmHistoryEntry[], ApiError>({
    queryKey: alarmsQueryKeys.history(name),
    queryFn: () => alarmsApi.getAlarmHistory(name),
  });
}

export function useSnsTopics(): UseQueryResult<SnsTopicOption[], ApiError> {
  return useQuery<SnsTopicOption[], ApiError>({
    queryKey: alarmsQueryKeys.snsTopics,
    queryFn: alarmsApi.listSnsTopics,
  });
}

export function useCreateAlarm(): UseMutationResult<AlarmSummary, ApiError, CreateAlarmInput> {
  const queryClient = useQueryClient();
  return useMutation<AlarmSummary, ApiError, CreateAlarmInput>({
    mutationFn: alarmsApi.createAlarm,
    onSuccess: async () => {
      await Promise.all([
        invalidateAlarms(queryClient),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export function useDeleteAlarms(): UseMutationResult<AlarmBatchResult, ApiError, string[]> {
  const queryClient = useQueryClient();
  return useMutation<AlarmBatchResult, ApiError, string[]>({
    mutationFn: (names) => runForEach(names, alarmsApi.deleteAlarm),
    // Only the list is refreshed: the deleted alarm's own page re-renders once before it
    // navigates away, and a removed or invalidated alarm query would refetch into a 404 there
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: alarmsQueryKeys.alarms, exact: true }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export interface ActionsEnabledChange {
  names: string[];
  enabled: boolean;
}

export function useSetAlarmActionsEnabled(): UseMutationResult<
  AlarmBatchResult,
  ApiError,
  ActionsEnabledChange
> {
  const queryClient = useQueryClient();
  return useMutation<AlarmBatchResult, ApiError, ActionsEnabledChange>({
    mutationFn: ({ names, enabled }) =>
      runForEach(names, (name) => alarmsApi.setActionsEnabled(name, enabled)),
    onSettled: () => invalidateAlarms(queryClient),
  });
}
