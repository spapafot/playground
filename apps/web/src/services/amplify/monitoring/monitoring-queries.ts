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
import { amplifyQueryKeys, invalidateAmplifyApp } from '../amplify-queries';
import { monitoringApi } from './monitoring-api';
import type {
  AccessLogs,
  AccessLogsInput,
  AlarmTopic,
  AmplifyAlarm,
  CreateAlarmInput,
} from './monitoring-types';

export const monitoringQueryKeys = {
  alarms: (appId: string) => [...amplifyQueryKeys.app(appId), 'alarms'] as const,
  alarmTopics: (appId: string) => [...amplifyQueryKeys.app(appId), 'alarm-topics'] as const,
  metrics: (appId: string, range: MetricTimeRangeId) =>
    [...amplifyQueryKeys.app(appId), 'metrics', range] as const,
  accessLogs: (appId: string, input: AccessLogsInput) =>
    [...amplifyQueryKeys.app(appId), 'access-logs', input] as const,
};

export function useAlarms(appId: string): UseQueryResult<AmplifyAlarm[], ApiError> {
  return useQuery<AmplifyAlarm[], ApiError>({
    queryKey: monitoringQueryKeys.alarms(appId),
    queryFn: () => monitoringApi.listAlarms(appId),
  });
}

export function useAlarmTopics(
  appId: string,
  enabled: boolean,
): UseQueryResult<AlarmTopic[], ApiError> {
  return useQuery<AlarmTopic[], ApiError>({
    queryKey: monitoringQueryKeys.alarmTopics(appId),
    queryFn: () => monitoringApi.listAlarmTopics(appId),
    enabled,
  });
}

export interface AppMetrics {
  window: MetricTimeWindow;
  metrics: MetricSeries[];
}

/** The window is computed when the query runs, so every refetch moves it up to now. */
export function useAppMetrics(
  appId: string,
  range: MetricTimeRangeId,
): UseQueryResult<AppMetrics, ApiError> {
  return useQuery<AppMetrics, ApiError>({
    queryKey: monitoringQueryKeys.metrics(appId, range),
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, metrics: await monitoringApi.getMetrics(appId, window) };
    },
  });
}

/** The logs of one domain and range; a 501 is final, so it is not retried. */
export function useAccessLogs(
  appId: string,
  input: AccessLogsInput | null,
): UseQueryResult<AccessLogs, ApiError> {
  return useQuery<AccessLogs, ApiError>({
    queryKey: input
      ? monitoringQueryKeys.accessLogs(appId, input)
      : [...amplifyQueryKeys.app(appId), 'access-logs'],
    queryFn: () => {
      if (!input) {
        throw new Error('Choose a domain to view logs.');
      }
      return monitoringApi.generateAccessLogs(appId, input);
    },
    enabled: input !== null,
    retry: false,
  });
}

export function useCreateAlarm(
  appId: string,
): UseMutationResult<AmplifyAlarm, ApiError, CreateAlarmInput> {
  const queryClient = useQueryClient();
  return useMutation<AmplifyAlarm, ApiError, CreateAlarmInput>({
    mutationFn: (input) => monitoringApi.createAlarm(appId, input),
    onSuccess: () => invalidateAmplifyApp(queryClient, appId),
  });
}

export function useDeleteAlarms(appId: string): UseMutationResult<void, ApiError, string[]> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string[]>({
    mutationFn: (alarmNames) => monitoringApi.deleteAlarms(appId, alarmNames),
    onSuccess: () => invalidateAmplifyApp(queryClient, appId),
  });
}
