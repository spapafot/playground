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
  AuthorizerChanges,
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

function useSaveAuthorizer<Variables>(
  apiId: string,
  mutationFn: (variables: Variables) => Promise<RestAuthorizer>,
): UseMutationResult<RestAuthorizer, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<RestAuthorizer, ApiError, Variables>({
    mutationFn,
    // The form needs the stored authorizer after a refused save
    onSettled: () => queryClient.invalidateQueries({ queryKey: restAuthorizerKeys.list(apiId) }),
  });
}

export function useCreateAuthorizer(apiId: string) {
  return useSaveAuthorizer(apiId, (input: AuthorizerInput) =>
    restAuthorizersApi.create(apiId, input),
  );
}

export interface AuthorizerUpdate {
  authorizerId: string;
  changes: AuthorizerChanges;
}

export function useUpdateAuthorizer(apiId: string) {
  return useSaveAuthorizer(apiId, ({ authorizerId, changes }: AuthorizerUpdate) =>
    restAuthorizersApi.update(apiId, authorizerId, changes),
  );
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
