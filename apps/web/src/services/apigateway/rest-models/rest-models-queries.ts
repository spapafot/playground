import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { restModelsApi } from './rest-models-api';
import type { CreateModelInput, RestModel, UpdateModelInput } from './rest-models-types';

export const restModelKeys = {
  list: (apiId: string) => ['apigateway', 'rest-apis', apiId, 'models'] as const,
};

export function useRestModels(apiId: string): UseQueryResult<RestModel[], ApiError> {
  return useQuery<RestModel[], ApiError>({
    queryKey: restModelKeys.list(apiId),
    queryFn: () => restModelsApi.list(apiId),
  });
}

export function useCreateModel(
  apiId: string,
): UseMutationResult<RestModel, ApiError, CreateModelInput> {
  const queryClient = useQueryClient();
  return useMutation<RestModel, ApiError, CreateModelInput>({
    mutationFn: (input) => restModelsApi.create(apiId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: restModelKeys.list(apiId) }),
  });
}

export function useUpdateModel(
  apiId: string,
  modelName: string,
): UseMutationResult<RestModel, ApiError, UpdateModelInput> {
  const queryClient = useQueryClient();
  return useMutation<RestModel, ApiError, UpdateModelInput>({
    mutationFn: (input) => restModelsApi.update(apiId, modelName, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: restModelKeys.list(apiId) }),
  });
}

export function useDeleteModel(apiId: string): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (modelName) => restModelsApi.remove(apiId, modelName),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: restModelKeys.list(apiId) }),
  });
}
