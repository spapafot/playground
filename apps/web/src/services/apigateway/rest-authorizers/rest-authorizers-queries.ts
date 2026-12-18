import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { restAuthorizersApi } from './rest-authorizers-api';
import type {
  AuthorizerInput,
  RestAuthorizer,
  TestAuthorizerInput,
  TestAuthorizerResult,
} from './rest-authorizers-types';

export const restAuthorizerKeys = {
  list: (apiId: string) => ['apigateway', 'rest-apis', apiId, 'authorizers'] as const,
};

export function useRestAuthorizers(apiId: string): UseQueryResult<RestAuthorizer[], ApiError> {
  return useQuery<RestAuthorizer[], ApiError>({
    queryKey: restAuthorizerKeys.list(apiId),
    queryFn: () => restAuthorizersApi.list(apiId),
  });
}

/** Creates the authorizer, or saves the one whose ID is given. */
export function useSaveAuthorizer(
  apiId: string,
  authorizerId: string | null,
): UseMutationResult<RestAuthorizer, ApiError, AuthorizerInput> {
  const queryClient = useQueryClient();
  return useMutation<RestAuthorizer, ApiError, AuthorizerInput>({
    mutationFn: (input) =>
      authorizerId === null
        ? restAuthorizersApi.create(apiId, input)
        : restAuthorizersApi.update(apiId, authorizerId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: restAuthorizerKeys.list(apiId) }),
  });
}

export function useDeleteAuthorizer(apiId: string): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (authorizerId) => restAuthorizersApi.remove(apiId, authorizerId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: restAuthorizerKeys.list(apiId) }),
  });
}

export function useTestAuthorizer(
  apiId: string,
  authorizerId: string,
): UseMutationResult<TestAuthorizerResult, ApiError, TestAuthorizerInput> {
  return useMutation<TestAuthorizerResult, ApiError, TestAuthorizerInput>({
    mutationFn: (input) => restAuthorizersApi.test(apiId, authorizerId, input),
  });
}
