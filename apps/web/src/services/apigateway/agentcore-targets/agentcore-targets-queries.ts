import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { agentCoreTargetsApi } from './agentcore-targets-api';
import type {
  AgentCoreGateway,
  AgentCoreTarget,
  CreateAgentCoreTargetInput,
} from './agentcore-targets-types';

export const agentCoreTargetKeys = {
  all: ['apigateway', 'agentcore-targets'] as const,
  gateways: ['apigateway', 'agentcore-targets', 'gateways'] as const,
};

export interface TargetRef {
  gatewayId: string;
  targetId: string;
}

export function useAgentCoreTargets(): UseQueryResult<AgentCoreTarget[], ApiError> {
  return useQuery<AgentCoreTarget[], ApiError>({
    queryKey: agentCoreTargetKeys.all,
    queryFn: agentCoreTargetsApi.list,
  });
}

export function useAgentCoreGateways(): UseQueryResult<AgentCoreGateway[], ApiError> {
  return useQuery<AgentCoreGateway[], ApiError>({
    queryKey: agentCoreTargetKeys.gateways,
    queryFn: agentCoreTargetsApi.listGateways,
  });
}

export function useCreateAgentCoreTarget(): UseMutationResult<
  AgentCoreTarget,
  ApiError,
  CreateAgentCoreTargetInput
> {
  const queryClient = useQueryClient();
  return useMutation<AgentCoreTarget, ApiError, CreateAgentCoreTargetInput>({
    mutationFn: agentCoreTargetsApi.create,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: agentCoreTargetKeys.all, exact: true }),
  });
}

export function useDeleteAgentCoreTarget(): UseMutationResult<void, ApiError, TargetRef> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, TargetRef>({
    mutationFn: agentCoreTargetsApi.remove,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: agentCoreTargetKeys.all, exact: true }),
  });
}
