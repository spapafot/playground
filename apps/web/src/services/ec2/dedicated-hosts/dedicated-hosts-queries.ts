import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys, invalidateEc2Areas } from '../ec2-query-keys';
import type { DedicatedHost } from './dedicated-host-types';
import { dedicatedHostsApi } from './dedicated-hosts-api';

export const dedicatedHostQueryKeys = {
  list: [...ec2QueryKeys.area('dedicated-hosts'), 'list'] as const,
  detail: (hostId: string) => ec2QueryKeys.resource('dedicated-hosts', hostId),
};

/** `enabled: false` waits, for a form that needs the hosts only for one choice. */
export function useDedicatedHosts({ enabled = true } = {}): UseQueryResult<
  DedicatedHost[],
  ApiError
> {
  return useQuery<DedicatedHost[], ApiError>({
    enabled,
    queryKey: dedicatedHostQueryKeys.list,
    queryFn: dedicatedHostsApi.list,
  });
}

export function useDedicatedHost(
  hostId: string,
  { enabled = true } = {},
): UseQueryResult<DedicatedHost, ApiError> {
  return useQuery<DedicatedHost, ApiError>({
    enabled,
    queryKey: dedicatedHostQueryKeys.detail(hostId),
    queryFn: () => dedicatedHostsApi.get(hostId),
  });
}

/** Any change of a host; the list and the open detail page refresh after it. */
export function useDedicatedHostChange<Input, Result>(
  change: (input: Input) => Promise<Result>,
): UseMutationResult<Result, ApiError, Input> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Input>({
    mutationFn: change,
    onSuccess: () => invalidateEc2Areas(queryClient, ['dedicated-hosts']),
  });
}
