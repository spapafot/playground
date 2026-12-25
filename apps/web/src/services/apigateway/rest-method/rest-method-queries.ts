import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { apigatewayKeys } from '../apigateway-queries';
import type { RestMethodDetail } from '../apigateway-types';
import { restMethodApi } from './rest-method-api';
import type {
  IntegrationResponseInput,
  MethodKey,
  MethodResponseInput,
  UpdateIntegrationRequestInput,
  UpdateIntegrationResponseInput,
  UpdateMethodRequestInput,
  UpdateMethodResponseInput,
} from './rest-method-types';

/** Every method edit answers the saved method, which replaces the cached one. */
function useMethodMutation<Input>(
  key: MethodKey,
  save: (input: Input) => Promise<RestMethodDetail>,
): UseMutationResult<RestMethodDetail, ApiError, Input> {
  const queryClient = useQueryClient();
  return useMutation<RestMethodDetail, ApiError, Input>({
    mutationFn: save,
    onSuccess: async (method) => {
      queryClient.setQueryData(
        apigatewayKeys.restMethod(key.apiId, key.resourceId, key.httpMethod),
        method,
      );
      await queryClient.invalidateQueries({ queryKey: apigatewayKeys.restResources(key.apiId) });
    },
    // The form needs the stored method after a refused save
    onError: () =>
      queryClient.invalidateQueries({
        queryKey: apigatewayKeys.restMethod(key.apiId, key.resourceId, key.httpMethod),
      }),
  });
}

/** Deletes answer nothing, so the method is read again. */
function useMethodDelete(
  key: MethodKey,
  remove: (statusCode: string) => Promise<void>,
): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: remove,
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: apigatewayKeys.restMethod(key.apiId, key.resourceId, key.httpMethod),
      }),
  });
}

export function useUpdateMethodRequest(key: MethodKey) {
  return useMethodMutation<UpdateMethodRequestInput>(key, (input) =>
    restMethodApi.updateMethodRequest(key, input),
  );
}

export function useUpdateIntegrationRequest(key: MethodKey) {
  return useMethodMutation<UpdateIntegrationRequestInput>(key, (input) =>
    restMethodApi.updateIntegrationRequest(key, input),
  );
}

export function useCreateMethodResponse(key: MethodKey) {
  return useMethodMutation<{ statusCode: string; input: MethodResponseInput }>(
    key,
    ({ statusCode, input }) => restMethodApi.createMethodResponse(key, statusCode, input),
  );
}

export function useUpdateMethodResponse(key: MethodKey) {
  return useMethodMutation<{ statusCode: string; input: UpdateMethodResponseInput }>(
    key,
    ({ statusCode, input }) => restMethodApi.updateMethodResponse(key, statusCode, input),
  );
}

export function useCreateIntegrationResponse(key: MethodKey) {
  return useMethodMutation<{ statusCode: string; input: IntegrationResponseInput }>(
    key,
    ({ statusCode, input }) => restMethodApi.createIntegrationResponse(key, statusCode, input),
  );
}

export function useUpdateIntegrationResponse(key: MethodKey) {
  return useMethodMutation<{ statusCode: string; input: UpdateIntegrationResponseInput }>(
    key,
    ({ statusCode, input }) => restMethodApi.updateIntegrationResponse(key, statusCode, input),
  );
}

export function useDeleteMethodResponse(key: MethodKey) {
  return useMethodDelete(key, (statusCode) => restMethodApi.deleteMethodResponse(key, statusCode));
}

export function useDeleteIntegrationResponse(key: MethodKey) {
  return useMethodDelete(key, (statusCode) =>
    restMethodApi.deleteIntegrationResponse(key, statusCode),
  );
}
