import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { serviceApiPath } from '../clusters/clusters-api';
import { clustersQueryKeys } from '../clusters/clusters-queries';
import type { AutoScalingInput, ServiceAutoScaling } from './auto-scaling-model';

/** An alarm can change the desired tasks at any time, so the tab reads its activities again. */
const ACTIVITY_POLL_INTERVAL_MS = 10_000;

function autoScalingPath(cluster: string, service: string): string {
  return `${serviceApiPath(cluster, service)}/auto-scaling`;
}

/** null while the service has no auto scaling. */
export function useAutoScaling(
  cluster: string,
  service: string,
  options: { isPolling?: boolean } = {},
): UseQueryResult<ServiceAutoScaling | null, ApiError> {
  return useQuery<ServiceAutoScaling | null, ApiError>({
    queryKey: [...clustersQueryKeys.service(cluster, service), 'auto-scaling'],
    queryFn: async () =>
      (await request<{ autoScaling: ServiceAutoScaling | null }>(autoScalingPath(cluster, service)))
        .autoScaling,
    refetchInterval: (query) =>
      options.isPolling && query.state.data ? ACTIVITY_POLL_INTERVAL_MS : false,
  });
}

/** Sets the limits and policies; null turns auto scaling off. */
export function useSaveAutoScaling(
  cluster: string,
  service: string,
): UseMutationResult<void, ApiError, AutoScalingInput | null> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, AutoScalingInput | null>({
    mutationFn: async (input) => {
      const path = autoScalingPath(cluster, service);
      await (input
        ? request<unknown>(path, { method: 'PUT', body: input })
        : request<void>(path, { method: 'DELETE' }));
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: clustersQueryKeys.service(cluster, service) }),
  });
}
