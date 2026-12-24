import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { apigatewayKeys } from '../apigateway-queries';
import type { HttpRoute } from '../apigateway-types';
import { httpAuthorizersApi } from './http-authorizers-api';
import type {
  HttpAuthorizer,
  HttpAuthorizerChanges,
  HttpAuthorizerInput,
  RouteAuthorizationInput,
} from './http-authorizers-types';

export const httpAuthorizerKeys = {
  list: (apiId: string) => [...apigatewayKeys.httpApi(apiId), 'authorizers'] as const,
};

export function useHttpAuthorizers(apiId: string): UseQueryResult<HttpAuthorizer[], ApiError> {
  return useQuery<HttpAuthorizer[], ApiError>({
    queryKey: httpAuthorizerKeys.list(apiId),
    queryFn: () => httpAuthorizersApi.list(apiId),
  });
}

function useSaveHttpAuthorizer<Variables>(
  apiId: string,
  mutationFn: (variables: Variables) => Promise<HttpAuthorizer>,
): UseMutationResult<HttpAuthorizer, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<HttpAuthorizer, ApiError, Variables>({
    mutationFn,
    // The form needs the stored authorizer after a refused save
    onSettled: () => queryClient.invalidateQueries({ queryKey: httpAuthorizerKeys.list(apiId) }),
  });
}

export function useCreateHttpAuthorizer(apiId: string) {
  return useSaveHttpAuthorizer(apiId, (input: HttpAuthorizerInput) =>
    httpAuthorizersApi.create(apiId, input),
  );
}

export interface HttpAuthorizerUpdate {
  authorizerId: string;
  changes: HttpAuthorizerChanges;
}

export function useUpdateHttpAuthorizer(apiId: string) {
  return useSaveHttpAuthorizer(apiId, ({ authorizerId, changes }: HttpAuthorizerUpdate) =>
    httpAuthorizersApi.update(apiId, authorizerId, changes),
  );
}

export function useDeleteHttpAuthorizer(apiId: string): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (authorizerId) => httpAuthorizersApi.remove(apiId, authorizerId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: httpAuthorizerKeys.list(apiId) }),
  });
}

export interface RouteAuthorizationChange {
  routeId: string;
  input: RouteAuthorizationInput;
}

/** Stages refresh too: a route change redeploys the stages that deploy automatically. */
export function useSetRouteAuthorization(
  apiId: string,
): UseMutationResult<HttpRoute, ApiError, RouteAuthorizationChange> {
  const queryClient = useQueryClient();
  return useMutation<HttpRoute, ApiError, RouteAuthorizationChange>({
    mutationFn: ({ routeId, input }) =>
      httpAuthorizersApi.setRouteAuthorization(apiId, routeId, input),
    // The dialog needs the stored route after a refused save
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: apigatewayKeys.httpRoutes(apiId) }),
        queryClient.invalidateQueries({ queryKey: apigatewayKeys.httpStages(apiId) }),
      ]),
  });
}
