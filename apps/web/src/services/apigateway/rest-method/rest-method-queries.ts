import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { apigatewayKeys } from '../apigateway-queries';
import type { RestMethodDetail } from '../apigateway-types';
import { restMethodApi } from './rest-method-api';
import type {
  IntegrationRequestInput,
  IntegrationResponseInput,
  MethodKey,
  MethodRequestInput,
  MethodResponseInput,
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
  return useMethodMutation<MethodRequestInput>(key, (input) =>
    restMethodApi.updateMethodRequest(key, input),
  );
}

export function useUpdateIntegrationRequest(key: MethodKey) {
  return useMethodMutation<IntegrationRequestInput>(key, (input) =>
    restMethodApi.updateIntegrationRequest(key, input),
  );
}

export function useSaveMethodResponse(key: MethodKey, existingStatusCode: string | null) {
  return useMethodMutation<{ statusCode: string; input: MethodResponseInput }>(
    key,
    ({ statusCode, input }) =>
      existingStatusCode === null
        ? restMethodApi.createMethodResponse(key, statusCode, input)
        : restMethodApi.updateMethodResponse(key, existingStatusCode, input),
  );
}

export function useSaveIntegrationResponse(key: MethodKey, existingStatusCode: string | null) {
  return useMethodMutation<{ statusCode: string; input: IntegrationResponseInput }>(
    key,
    ({ statusCode, input }) =>
      existingStatusCode === null
        ? restMethodApi.createIntegrationResponse(key, statusCode, input)
        : restMethodApi.updateIntegrationResponse(key, existingStatusCode, input),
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
