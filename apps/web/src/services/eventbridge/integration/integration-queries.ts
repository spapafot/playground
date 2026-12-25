import {
  useMutation,
  type UseMutationResult,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { invalidateEventBridge } from '../eventbridge-queries';
import { integrationApi } from './integration-api';
import type {
  ApiDestinationDetail,
  ApiDestinationEdit,
  ApiDestinationSummary,
  ConnectionDetail,
  ConnectionEdit,
  ConnectionSummary,
  CreateApiDestinationInput,
  CreateConnectionInput,
} from './integration-types';

const TRANSITION_REFRESH_MS = 1000;
const TRANSITION_SUFFIX = 'ING';

export const integrationKeys = {
  connections: ['eventbridge', 'connections'] as const,
  connection: (name: string) => ['eventbridge', 'connections', name] as const,
  apiDestinations: ['eventbridge', 'api-destinations'] as const,
  apiDestination: (name: string) => ['eventbridge', 'api-destinations', name] as const,
};

/** AUTHORIZING, DEAUTHORIZING, CREATING, UPDATING and DELETING connections. */
export function isConnectionInTransition(state: string): boolean {
  return state.endsWith(TRANSITION_SUFFIX);
}

export function useConnections(): UseQueryResult<ConnectionSummary[], ApiError> {
  return useQuery<ConnectionSummary[], ApiError>({
    queryKey: integrationKeys.connections,
    queryFn: integrationApi.listConnections,
    refetchInterval: ({ state }) =>
      state.data?.some((connection) => isConnectionInTransition(connection.state))
        ? TRANSITION_REFRESH_MS
        : false,
  });
}

export function useConnection(name: string): UseQueryResult<ConnectionDetail, ApiError> {
  return useQuery<ConnectionDetail, ApiError>({
    queryKey: integrationKeys.connection(name),
    queryFn: () => integrationApi.getConnection(name),
    refetchInterval: ({ state }) =>
      state.data && isConnectionInTransition(state.data.state) ? TRANSITION_REFRESH_MS : false,
  });
}

export function useApiDestinations(
  isEnabled = true,
): UseQueryResult<ApiDestinationSummary[], ApiError> {
  return useQuery<ApiDestinationSummary[], ApiError>({
    queryKey: integrationKeys.apiDestinations,
    queryFn: integrationApi.listApiDestinations,
    enabled: isEnabled,
  });
}

export function useApiDestination(name: string): UseQueryResult<ApiDestinationDetail, ApiError> {
  return useQuery<ApiDestinationDetail, ApiError>({
    queryKey: integrationKeys.apiDestination(name),
    queryFn: () => integrationApi.getApiDestination(name),
  });
}

/** Rule targets list the API destinations, so every change refreshes all of EventBridge. */
function useIntegrationMutation<Variables, Result>(
  mutationFn: (variables: Variables) => Promise<Result>,
  deletedKey?: (variables: Variables) => readonly string[],
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    // Also after a refusal: then something else may have changed
    onSettled: (_result, error, variables) =>
      invalidateEventBridge(queryClient, deletedKey && !error ? [deletedKey(variables)] : []),
  });
}

export function useCreateConnection() {
  return useIntegrationMutation((input: CreateConnectionInput) =>
    integrationApi.createConnection(input),
  );
}

export function useUpdateConnection(name: string) {
  return useIntegrationMutation((edit: ConnectionEdit) =>
    integrationApi.updateConnection(name, edit),
  );
}

export function useDeauthorizeConnection() {
  return useIntegrationMutation(integrationApi.deauthorizeConnection);
}

export function useDeleteConnection() {
  return useIntegrationMutation(integrationApi.deleteConnection, integrationKeys.connection);
}

export function useCreateApiDestination() {
  return useIntegrationMutation((input: CreateApiDestinationInput) =>
    integrationApi.createApiDestination(input),
  );
}

export function useUpdateApiDestination(name: string) {
  return useIntegrationMutation((edit: ApiDestinationEdit) =>
    integrationApi.updateApiDestination(name, edit),
  );
}

export function useDeleteApiDestination() {
  return useIntegrationMutation(
    integrationApi.deleteApiDestination,
    integrationKeys.apiDestination,
  );
}
