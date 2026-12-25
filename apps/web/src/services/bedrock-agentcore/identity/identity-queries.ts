import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { agentCoreKeys, useAgentCoreMutation } from '../agentcore-queries';
import {
  createApiKey,
  createWorkloadIdentity,
  deleteApiKey,
  deleteWorkloadIdentity,
  getApiKey,
  getWorkloadIdentity,
  listApiKeys,
  listWorkloadIdentities,
  updateApiKey,
  updateWorkloadIdentity,
} from './identity-api';
import type {
  ApiKey,
  ApiKeySummary,
  UpdateApiKeyInput,
  UpdateWorkloadIdentityInput,
  WorkloadIdentity,
  WorkloadIdentitySummary,
} from './identity-types';

const API_KEYS_KEY = [...agentCoreKeys.area('outbound-auth'), 'api-keys'] as const;
const IDENTITIES_KEY = agentCoreKeys.area('workload-identities');

export const identityKeys = {
  apiKey: (name: string) => [...API_KEYS_KEY, 'details', name] as const,
  workloadIdentity: (name: string) => [...IDENTITIES_KEY, 'details', name] as const,
};

export function useApiKeys(): UseQueryResult<ApiKeySummary[], ApiError> {
  return useQuery<ApiKeySummary[], ApiError>({
    queryKey: [...API_KEYS_KEY, 'list'],
    queryFn: listApiKeys,
  });
}

export function useApiKey(name: string): UseQueryResult<ApiKey, ApiError> {
  return useQuery<ApiKey, ApiError>({
    queryKey: identityKeys.apiKey(name),
    queryFn: () => getApiKey(name),
  });
}

export function useCreateApiKey() {
  return useAgentCoreMutation(createApiKey, () => [API_KEYS_KEY]);
}

export function useUpdateApiKey(name: string) {
  return useAgentCoreMutation(
    (input: UpdateApiKeyInput) => updateApiKey(name, input),
    () => [API_KEYS_KEY],
  );
}

export function useDeleteApiKey() {
  return useAgentCoreMutation(
    deleteApiKey,
    () => [API_KEYS_KEY],
    (name: string) => [identityKeys.apiKey(name)],
  );
}

export function useWorkloadIdentities(): UseQueryResult<WorkloadIdentitySummary[], ApiError> {
  return useQuery<WorkloadIdentitySummary[], ApiError>({
    queryKey: [...IDENTITIES_KEY, 'list'],
    queryFn: listWorkloadIdentities,
  });
}

export function useWorkloadIdentity(name: string): UseQueryResult<WorkloadIdentity, ApiError> {
  return useQuery<WorkloadIdentity, ApiError>({
    queryKey: identityKeys.workloadIdentity(name),
    queryFn: () => getWorkloadIdentity(name),
  });
}

export function useCreateWorkloadIdentity() {
  return useAgentCoreMutation(createWorkloadIdentity, () => [IDENTITIES_KEY]);
}

export function useUpdateWorkloadIdentity(name: string) {
  return useAgentCoreMutation(
    (input: UpdateWorkloadIdentityInput) => updateWorkloadIdentity(name, input),
    () => [IDENTITIES_KEY],
  );
}

export function useDeleteWorkloadIdentity() {
  return useAgentCoreMutation(
    deleteWorkloadIdentity,
    () => [IDENTITIES_KEY],
    (name: string) => [identityKeys.workloadIdentity(name)],
  );
}
