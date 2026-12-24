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
import type { MapChanges } from '../map-changes';
import { restStagesApi } from './rest-stages-api';
import type {
  CanaryChanges,
  CanaryInput,
  CreateStageInput,
  RestDeployment,
  RestStageDetail,
  StageSettingsChanges,
} from './rest-stages-types';

export function restStageKey(apiId: string, stageName: string) {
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
    queryKey: restStageKey(apiId, stageName),
    queryFn: () => restStagesApi.get(apiId, stageName),
  });
}

export function useRestDeployments(apiId: string): UseQueryResult<RestDeployment[], ApiError> {
  return useQuery<RestDeployment[], ApiError>({
    queryKey: apigatewayKeys.restDeployments(apiId),
    queryFn: () => restStagesApi.listDeployments(apiId),
  });
}

/**
 * A stage mutation that refreshes every stage view of the API. After a refused save the form needs
 * the stage as it is now.
 */
function useStageMutation<Variables, Result = RestStageDetail>(
  apiId: string,
  mutationFn: (variables: Variables) => Promise<Result>,
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSettled: () => invalidateStages(queryClient, apiId),
  });
}

export function useCreateRestStage(apiId: string) {
  return useStageMutation(apiId, (input: CreateStageInput) => restStagesApi.create(apiId, input));
}

export function useUpdateStageSettings(apiId: string, stageName: string) {
  return useStageMutation(apiId, (changes: StageSettingsChanges) =>
    restStagesApi.updateSettings(apiId, stageName, changes),
  );
}

export function useUpdateStageVariables(apiId: string, stageName: string) {
  return useStageMutation(apiId, (variables: MapChanges<string>) =>
    restStagesApi.updateVariables(apiId, stageName, variables),
  );
}

export function useChangeStageDeployment(apiId: string, stageName: string) {
  return useStageMutation(apiId, (deploymentId: string) =>
    restStagesApi.changeDeployment(apiId, stageName, deploymentId),
  );
}

export function useCreateCanary(apiId: string, stageName: string) {
  return useStageMutation(apiId, (input: CanaryInput) =>
    restStagesApi.createCanary(apiId, stageName, input),
  );
}

export function useUpdateCanary(apiId: string, stageName: string) {
  return useStageMutation(apiId, (changes: CanaryChanges) =>
    restStagesApi.updateCanary(apiId, stageName, changes),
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
