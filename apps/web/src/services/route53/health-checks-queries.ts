import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { refreshAfterDelete } from '../../api/remove-queries-once-unused';
import { metricTimeWindow, type MetricTimeRangeId } from '../../components/metric-time-range';
import type { MetricsResult } from '../ec2/components/MetricsContainer';
import {
  healthChecksApi,
  type HealthCheckSwitches,
  type NewHealthCheckSource,
} from './health-checks-api';
import { route53Keys, useHealthChecks } from './route53-queries';
import type {
  CreateHealthCheckInput,
  HealthCheck,
  HealthCheckers,
  HealthCheckSource,
  HealthStatus,
  NamedHealthCheckSettings,
} from './route53-types';

/** A health check asks every 10 or 30 seconds, and its metric has one datapoint a minute. */
const STATUS_POLL_MS = 10_000;
const SOURCE_POLL_MS = 3_000;

/** All but the sources below the key of the list, so that every change reads them again. */
export const healthCheckKeys = {
  healthCheck: (id: string) => [...route53Keys.healthChecks, 'detail', id] as const,
  statuses: [...route53Keys.healthChecks, 'statuses'] as const,
  checkers: (id: string) => [...route53Keys.healthChecks, 'detail', id, 'checkers'] as const,
  metrics: (id: string, range: MetricTimeRangeId) =>
    [...route53Keys.healthChecks, 'detail', id, 'metrics', range] as const,
  sources: ['route53', 'health-check-sources'] as const,
};

/** Whether a source is on its way to another state, such as CREATE_IN_PROGRESS. */
export function isSourceChanging({ status }: Pick<HealthCheckSource, 'status'>): boolean {
  return /_(PENDING|IN_PROGRESS)$/.test(status);
}

export function useHealthCheck(id: string): UseQueryResult<HealthCheck, ApiError> {
  return useQuery<HealthCheck, ApiError>({
    queryKey: healthCheckKeys.healthCheck(id),
    queryFn: () => healthChecksApi.getHealthCheck(id),
    enabled: id !== '',
  });
}

/** The list as it is now, for the page that shows the statuses next to it. */
export function usePolledHealthChecks(): UseQueryResult<HealthCheck[], ApiError> {
  return useHealthChecks(STATUS_POLL_MS);
}

export function useHealthStatuses(): UseQueryResult<HealthStatus[], ApiError> {
  return useQuery<HealthStatus[], ApiError>({
    queryKey: healthCheckKeys.statuses,
    queryFn: healthChecksApi.listStatuses,
    refetchInterval: STATUS_POLL_MS,
  });
}

export function useHealthCheckers(id: string): UseQueryResult<HealthCheckers, ApiError> {
  return useQuery<HealthCheckers, ApiError>({
    queryKey: healthCheckKeys.checkers(id),
    queryFn: () => healthChecksApi.getCheckers(id),
    refetchInterval: STATUS_POLL_MS,
  });
}

export function useHealthCheckMetrics(
  id: string,
  range: MetricTimeRangeId,
): UseQueryResult<MetricsResult, ApiError> {
  return useQuery<MetricsResult, ApiError>({
    queryKey: healthCheckKeys.metrics(id, range),
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, metrics: await healthChecksApi.getMetrics(id, window) };
    },
  });
}

export function useCreateHealthCheck(): UseMutationResult<
  HealthCheck,
  ApiError,
  CreateHealthCheckInput
> {
  const queryClient = useQueryClient();
  return useMutation<HealthCheck, ApiError, CreateHealthCheckInput>({
    mutationFn: healthChecksApi.createHealthCheck,
    // Also after a failure: a health check that couldn't be taken back is there
    onSettled: () => queryClient.invalidateQueries({ queryKey: route53Keys.healthChecks }),
  });
}

interface UpdateHealthCheckVariables {
  edited: NamedHealthCheckSettings;
  loaded: NamedHealthCheckSettings;
}

export function useUpdateHealthCheck(
  id: string,
): UseMutationResult<void, ApiError, UpdateHealthCheckVariables> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, UpdateHealthCheckVariables>({
    mutationFn: ({ edited, loaded }) => healthChecksApi.updateHealthCheck(id, edited, loaded),
    // Also after a failure: the form then offers to save over the new state. A new name is a tag
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: route53Keys.healthChecks }),
        queryClient.invalidateQueries({ queryKey: route53Keys.tags('healthcheck', id) }),
      ]),
  });
}

export function useSetHealthCheckSwitches(
  id: string,
): UseMutationResult<void, ApiError, HealthCheckSwitches> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, HealthCheckSwitches>({
    mutationFn: (switches) => healthChecksApi.setSwitches(id, switches),
    onSettled: () => queryClient.invalidateQueries({ queryKey: route53Keys.healthChecks }),
  });
}

export function useDeleteHealthCheck(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: healthChecksApi.deleteHealthCheck,
    onSuccess: (_result, id) =>
      refreshAfterDelete(queryClient, healthCheckKeys.healthCheck(id), [route53Keys.healthChecks]),
  });
}

export function useHealthCheckSources(): UseQueryResult<HealthCheckSource[], ApiError> {
  return useQuery<HealthCheckSource[], ApiError>({
    queryKey: healthCheckKeys.sources,
    queryFn: healthChecksApi.listSources,
    refetchInterval: ({ state }) => state.data?.some(isSourceChanging) && SOURCE_POLL_MS,
  });
}

export function useCreateSource(): UseMutationResult<
  HealthCheckSource,
  ApiError,
  NewHealthCheckSource
> {
  const queryClient = useQueryClient();
  return useMutation<HealthCheckSource, ApiError, NewHealthCheckSource>({
    mutationFn: healthChecksApi.createSource,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: healthCheckKeys.sources }),
  });
}

export function useDeleteSource(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: healthChecksApi.deleteSource,
    onSettled: () => queryClient.invalidateQueries({ queryKey: healthCheckKeys.sources }),
  });
}
