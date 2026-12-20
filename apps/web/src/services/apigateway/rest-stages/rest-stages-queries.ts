import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { apigatewayKeys } from '../apigateway-queries';
import { restStagesApi } from './rest-stages-api';
import type {
  CanaryInput,
  CreateStageInput,
  RestDeployment,
  RestStageDetail,
  StageSettingsInput,
} from './rest-stages-types';

function stageKey(apiId: string, stageName: string) {
  return [...apigatewayKeys.restStages(apiId), stageName] as const;
}

/** The stage list and details, and the deployments, whose serving stages change with them. */
async function invalidateStages(queryClient: QueryClient, apiId: string): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: apigatewayKeys.restStages(apiId) }),
    queryClient.invalidateQueries({ queryKey: apigatewayKeys.restDeployments(apiId) }),
  ]);
}

export function useRestStage(
  apiId: string,
  stageName: string,
): UseQueryResult<RestStageDetail, ApiError> {
  return useQuery<RestStageDetail, ApiError>({
    queryKey: stageKey(apiId, stageName),
    queryFn: () => restStagesApi.get(apiId, stageName),
  });
}

export function useRestDeployments(apiId: string): UseQueryResult<RestDeployment[], ApiError> {
  return useQuery<RestDeployment[], ApiError>({
    queryKey: apigatewayKeys.restDeployments(apiId),
    queryFn: () => restStagesApi.listDeployments(apiId),
  });
}

/** A stage mutation that refreshes every stage view of the API once it succeeds. */
function useStageMutation<Variables, Result = RestStageDetail>(
  apiId: string,
  mutationFn: (variables: Variables) => Promise<Result>,
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSuccess: () => invalidateStages(queryClient, apiId),
  });
}

export function useCreateRestStage(apiId: string) {
  return useStageMutation(apiId, (input: CreateStageInput) => restStagesApi.create(apiId, input));
}

export function useUpdateStageSettings(apiId: string, stageName: string) {
  return useStageMutation(apiId, (input: StageSettingsInput) =>
    restStagesApi.updateSettings(apiId, stageName, input),
  );
}

export function useUpdateStageVariables(apiId: string, stageName: string) {
  return useStageMutation(apiId, (variables: Record<string, string>) =>
    restStagesApi.updateVariables(apiId, stageName, variables),
  );
}

export function useChangeStageDeployment(apiId: string, stageName: string) {
  return useStageMutation(apiId, (deploymentId: string) =>
    restStagesApi.changeDeployment(apiId, stageName, deploymentId),
  );
}

export function useSaveCanary(apiId: string, stageName: string) {
  return useStageMutation(apiId, (input: CanaryInput) =>
    restStagesApi.saveCanary(apiId, stageName, input),
  );
}

export function useDeleteCanary(apiId: string, stageName: string) {
  return useStageMutation(apiId, () => restStagesApi.deleteCanary(apiId, stageName));
}

export function usePromoteCanary(apiId: string, stageName: string) {
  return useStageMutation(apiId, () => restStagesApi.promoteCanary(apiId, stageName));
}

export function useDeployToCanary(apiId: string, stageName: string) {
  return useStageMutation(apiId, (description: string) =>
    restStagesApi.deployToCanary(apiId, stageName, description),
  );
}

export function useDeleteDeployment(apiId: string) {
  return useStageMutation(apiId, (deploymentId: string) =>
    restStagesApi.deleteDeployment(apiId, deploymentId),
  );
}
