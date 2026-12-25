import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { agentCoreKeys, useAgentCoreMutation } from '../agentcore-queries';
import { saveWithRole, type WithRole } from '../components/service-role';
import { TRANSITIONAL_REFRESH_MS } from '../identity-memory/identity-memory-format';
import { isSettling } from '../tools/tools-format';
import {
  createCapacityProvider,
  deleteCapacityProvider,
  getCapacityProvider,
  listAttachedAgentVersions,
  listCapacityProviders,
  updateCapacityProvider,
} from './capacity-api';
import type {
  AttachedAgentVersion,
  CapacityProvider,
  CapacityProviderSummary,
  CreateCapacityProviderInput,
  UpdateCapacityProviderInput,
} from './capacity-types';

const PROVIDERS_KEY = agentCoreKeys.area('capacity-providers');

export const capacityKeys = {
  provider: (id: string) => [...PROVIDERS_KEY, 'details', id] as const,
  agentVersions: (id: string) => [...PROVIDERS_KEY, 'agent-versions', id] as const,
};

/** Reads again while a change is under way, which takes some seconds. */
function refreshWhileSettling(items: readonly { status: string | null }[]): number | false {
  return items.some(({ status }) => isSettling(status)) ? TRANSITIONAL_REFRESH_MS : false;
}

export function useCapacityProviders(): UseQueryResult<CapacityProviderSummary[], ApiError> {
  return useQuery<CapacityProviderSummary[], ApiError>({
    queryKey: [...PROVIDERS_KEY, 'list'],
    queryFn: listCapacityProviders,
    refetchInterval: ({ state }) => refreshWhileSettling(state.data ?? []),
  });
}

/** An empty ID reads nothing, for a create form that duplicates none. */
export function useCapacityProvider(id: string): UseQueryResult<CapacityProvider, ApiError> {
  return useQuery<CapacityProvider, ApiError>({
    queryKey: capacityKeys.provider(id),
    queryFn: () => getCapacityProvider(id),
    enabled: id !== '',
    refetchInterval: ({ state }) => refreshWhileSettling(state.data ? [state.data] : []),
  });
}

export function useAttachedAgentVersions(
  id: string,
): UseQueryResult<AttachedAgentVersion[], ApiError> {
  return useQuery<AttachedAgentVersion[], ApiError>({
    queryKey: capacityKeys.agentVersions(id),
    queryFn: () => listAttachedAgentVersions(id),
    refetchInterval: ({ state }) => refreshWhileSettling(state.data ?? []),
  });
}

export function useCreateCapacityProvider() {
  return useAgentCoreMutation(
    ({ role, ...input }: WithRole<CreateCapacityProviderInput, 'operatorRoleArn'>) =>
      saveWithRole(role, (operatorRoleArn) =>
        createCapacityProvider({ ...input, operatorRoleArn }),
      ),
    () => [PROVIDERS_KEY, agentCoreKeys.serviceRoles],
  );
}

export function useUpdateCapacityProvider(id: string) {
  return useAgentCoreMutation(
    (input: UpdateCapacityProviderInput) => updateCapacityProvider(id, input),
    () => [PROVIDERS_KEY],
  );
}

export function useDeleteCapacityProvider() {
  return useAgentCoreMutation(
    deleteCapacityProvider,
    () => [PROVIDERS_KEY],
    (id: string) => [capacityKeys.provider(id), capacityKeys.agentVersions(id)],
  );
}
