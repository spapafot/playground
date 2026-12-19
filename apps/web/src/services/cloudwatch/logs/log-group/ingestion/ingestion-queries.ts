import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ApiError } from '../../../../../api/client';
import { logsQueryKeys } from '../../logs-queries';
import { refreshGroup } from '../settings/log-settings-queries';
import { ingestionApi, type SyslogConfiguration, type VpcEndpointSummary } from './ingestion-api';

export const ingestionQueryKeys = {
  syslog: (logGroupName: string) =>
    [...logsQueryKeys.logGroup(logGroupName), 'syslog-configurations'] as const,
  vpcEndpoints: ['cloudwatch', 'vpc-endpoints'] as const,
};

export function useSetBearerTokenAuthentication(logGroupName: string) {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, boolean>({
    mutationFn: (enabled: boolean) =>
      ingestionApi.setBearerTokenAuthentication(logGroupName, enabled),
    onSettled: () => refreshGroup(queryClient, logGroupName),
  });
}

export function useSyslogConfigurations(logGroupName: string) {
  return useQuery<SyslogConfiguration[], ApiError>({
    queryKey: ingestionQueryKeys.syslog(logGroupName),
    queryFn: () => ingestionApi.listSyslogConfigurations(logGroupName),
  });
}

export function useVpcEndpoints() {
  return useQuery<VpcEndpointSummary[], ApiError>({
    queryKey: ingestionQueryKeys.vpcEndpoints,
    queryFn: ingestionApi.listVpcEndpoints,
  });
}

/** Adds or removes one endpoint; the group's details show whether any is left. */
export function useChangeSyslogConfiguration(logGroupName: string) {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { vpcEndpointId: string; remove: boolean }>({
    mutationFn: ({ vpcEndpointId, remove }) =>
      remove
        ? ingestionApi.removeSyslogConfiguration(logGroupName, vpcEndpointId)
        : ingestionApi.addSyslogConfiguration(logGroupName, vpcEndpointId),
    // The syslog list sits under the group's key, so refreshing the group refreshes it too
    onSettled: () => refreshGroup(queryClient, logGroupName),
  });
}
