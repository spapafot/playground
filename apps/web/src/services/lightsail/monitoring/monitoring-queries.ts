import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import {
  metricTimeWindow,
  type MetricTimeRangeId,
  type MetricTimeWindow,
} from '../../../components/metric-time-range';
import type { MetricSeries } from '../../../components/MetricChart';
import { lightsailQueryKeys, useLightsailMutation } from '../lightsail-queries';
import { monitoringApi } from './monitoring-api';
import type {
  AlarmState,
  AlarmSummary,
  ContactMethodSummary,
  ContactProtocol,
  InstanceMetricName,
  PutAlarmInput,
} from './monitoring-types';

// Metrics sit under the instance's key, so refreshing the instance refreshes its graphs too
export const monitoringQueryKeys = {
  instanceMetric: (name: string, metric: InstanceMetricName, range: MetricTimeRangeId) =>
    [...lightsailQueryKeys.instance(name), 'metrics', metric, range] as const,
};

export interface InstanceMetricData {
  window: MetricTimeWindow;
  metrics: MetricSeries[];
}

export function useInstanceMetric(
  instanceName: string,
  metric: InstanceMetricName,
  range: MetricTimeRangeId,
): UseQueryResult<InstanceMetricData, ApiError> {
  return useQuery<InstanceMetricData, ApiError>({
    queryKey: monitoringQueryKeys.instanceMetric(instanceName, metric, range),
    queryFn: async () => {
      const answer = await monitoringApi.getInstanceMetric(instanceName, metric, range);
      return {
        // The axis covers the window the API read, which ends when it answered
        window: {
          startTime: new Date(answer.startTime),
          endTime: new Date(answer.endTime),
          period: metricTimeWindow(range).period,
        },
        metrics: answer.metrics,
      };
    },
  });
}

/** Every alarm of the account; pages filter by resource and metric. */
export function useAlarms(): UseQueryResult<AlarmSummary[], ApiError> {
  return useQuery<AlarmSummary[], ApiError>({
    queryKey: lightsailQueryKeys.alarms,
    queryFn: monitoringApi.listAlarms,
  });
}

export function useContactMethods(): UseQueryResult<ContactMethodSummary[], ApiError> {
  return useQuery<ContactMethodSummary[], ApiError>({
    queryKey: lightsailQueryKeys.contactMethods,
    queryFn: monitoringApi.listContactMethods,
  });
}

export function usePutAlarm(): UseMutationResult<AlarmSummary, ApiError, PutAlarmInput> {
  return useLightsailMutation(monitoringApi.putAlarm, [lightsailQueryKeys.alarms], {
    changesCount: true,
  });
}

export function useDeleteAlarm(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(monitoringApi.deleteAlarm, [lightsailQueryKeys.alarms], {
    changesCount: true,
  });
}

export function useTestAlarm(): UseMutationResult<
  void,
  ApiError,
  { name: string; state: AlarmState }
> {
  return useLightsailMutation(monitoringApi.testAlarm, [lightsailQueryKeys.alarms]);
}

export function useCreateContactMethod(): UseMutationResult<
  ContactMethodSummary,
  ApiError,
  { protocol: ContactProtocol; contactEndpoint: string }
> {
  return useLightsailMutation(
    monitoringApi.createContactMethod,
    [lightsailQueryKeys.contactMethods],
    { changesCount: true },
  );
}

export function useDeleteContactMethod(): UseMutationResult<void, ApiError, ContactProtocol> {
  return useLightsailMutation(
    monitoringApi.deleteContactMethod,
    [lightsailQueryKeys.contactMethods],
    { changesCount: true },
  );
}

export function useSendEmailVerification(): UseMutationResult<void, ApiError, void> {
  return useLightsailMutation(
    () => monitoringApi.sendEmailVerification(),
    [lightsailQueryKeys.contactMethods],
  );
}
