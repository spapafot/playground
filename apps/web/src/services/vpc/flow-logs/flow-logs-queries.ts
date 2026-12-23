import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { serviceRolesQueryKey } from '../../../components/service-role';
import { useVpcDeletion } from '../vpc-mutations';
import { invalidateVpcAreas, vpcQueryKeys } from '../vpc-query-keys';
import { type CreateFlowLogInput, type FlowLogSummary, flowLogsApi } from './flow-logs-api';

export function useFlowLogs(resourceId: string): UseQueryResult<FlowLogSummary[], ApiError> {
  return useQuery<FlowLogSummary[], ApiError>({
    queryKey: [...vpcQueryKeys.area('flow-logs'), 'list', resourceId],
    queryFn: () => flowLogsApi.list(resourceId),
  });
}

export function useCreateFlowLog() {
  const queryClient = useQueryClient();
  return useMutation<string[], ApiError, CreateFlowLogInput>({
    mutationFn: flowLogsApi.create,
    // A failed create may have made and removed a role, which the role picker lists
    onSettled: () =>
      Promise.all([
        invalidateVpcAreas(queryClient, ['flow-logs']),
        queryClient.invalidateQueries({ queryKey: serviceRolesQueryKey('vpc') }),
      ]),
  });
}

export function useDeleteFlowLog() {
  return useVpcDeletion(flowLogsApi.delete, 'flow-logs', { vpc: [] });
}

/** The CloudWatch Logs log groups the destination field suggests. */
export function useLogGroupNames(): UseQueryResult<string[], ApiError> {
  return useQuery<string[], ApiError>({
    queryKey: [...vpcQueryKeys.area('flow-logs'), 'log-groups'],
    queryFn: async () => {
      const path = '/cloudwatch/log-groups';
      const { logGroups } = await request<{ logGroups: Array<{ name: string }> }>(path);
      return logGroups.map((logGroup) => logGroup.name);
    },
  });
}
