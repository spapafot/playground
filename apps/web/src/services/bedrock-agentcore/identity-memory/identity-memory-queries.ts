import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { agentCoreKeys, useAgentCoreMutation } from '../agentcore-queries';
import { saveWithOptionalRole, type WithOptionalRole } from '../components/service-role';
import {
  createMemory,
  createOAuthClient,
  deleteBatchEvaluations,
  deleteMemories,
  deleteOAuthClients,
  getBatchEvaluation,
  getMemory,
  getOAuthClient,
  getTokenVault,
  listBatchEvaluations,
  listKnowledgeBases,
  listMemories,
  listOAuthClients,
  setTokenVaultKey,
  startBatchEvaluation,
  stopBatchEvaluation,
  updateMemory,
  updateOAuthClient,
} from './identity-memory-api';
import {
  isEvaluationRunning,
  isMemoryChanging,
  TRANSITIONAL_REFRESH_MS,
} from './identity-memory-format';
import type {
  BatchEvaluation,
  CreateMemoryInput,
  KnowledgeBaseSummary,
  Memory,
  OAuthClient,
  OAuthClientSummary,
  TokenVault,
  UpdateMemoryInput,
  UpdateOAuthClientInput,
} from './identity-memory-types';

const OUTBOUND_AUTH_KEY = agentCoreKeys.area('outbound-auth');
const MEMORIES_KEY = agentCoreKeys.area('memories');
const EVALUATIONS_KEY = agentCoreKeys.area('evaluations');
const KNOWLEDGE_BASES_KEY = agentCoreKeys.area('knowledge-bases');

export const identityMemoryKeys = {
  outboundAuth: OUTBOUND_AUTH_KEY,
  oauthClients: [...OUTBOUND_AUTH_KEY, 'oauth-clients'] as const,
  oauthClient: (name: string) => [...OUTBOUND_AUTH_KEY, 'oauth-clients', name] as const,
  tokenVault: [...OUTBOUND_AUTH_KEY, 'token-vault'] as const,
  memories: MEMORIES_KEY,
  memoryList: [...MEMORIES_KEY, 'list'] as const,
  memory: (id: string) => agentCoreKeys.resource('memories', id),
  /** Its events and records. */
  memoryContents: (id: string) => [...agentCoreKeys.resource('memories', id), 'contents'] as const,
  evaluations: EVALUATIONS_KEY,
  evaluationList: [...EVALUATIONS_KEY, 'list'] as const,
  evaluation: (id: string) => agentCoreKeys.resource('evaluations', id),
  knowledgeBaseList: [...KNOWLEDGE_BASES_KEY, 'list'] as const,
};

export function useOAuthClients(): UseQueryResult<OAuthClientSummary[], ApiError> {
  return useQuery<OAuthClientSummary[], ApiError>({
    queryKey: [...identityMemoryKeys.oauthClients, 'list'],
    queryFn: listOAuthClients,
  });
}

export function useOAuthClient(name: string): UseQueryResult<OAuthClient, ApiError> {
  return useQuery<OAuthClient, ApiError>({
    queryKey: identityMemoryKeys.oauthClient(name),
    queryFn: () => getOAuthClient(name),
  });
}

export function useCreateOAuthClient() {
  return useAgentCoreMutation(createOAuthClient, () => [identityMemoryKeys.oauthClients]);
}

export function useUpdateOAuthClient(name: string) {
  return useAgentCoreMutation(
    (input: UpdateOAuthClientInput) => updateOAuthClient(name, input),
    () => [identityMemoryKeys.oauthClients],
  );
}

export function useDeleteOAuthClients() {
  return useAgentCoreMutation(
    deleteOAuthClients,
    () => [identityMemoryKeys.oauthClients],
    (names) => names.map((name) => identityMemoryKeys.oauthClient(name)),
  );
}

export function useTokenVault(): UseQueryResult<TokenVault, ApiError> {
  return useQuery<TokenVault, ApiError>({
    queryKey: identityMemoryKeys.tokenVault,
    queryFn: getTokenVault,
  });
}

export function useSetTokenVaultKey() {
  return useAgentCoreMutation(setTokenVaultKey, () => [identityMemoryKeys.tokenVault]);
}

export function useMemories(): UseQueryResult<Memory[], ApiError> {
  return useQuery<Memory[], ApiError>({
    queryKey: identityMemoryKeys.memoryList,
    queryFn: listMemories,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((memory) => isMemoryChanging(memory.status))
        ? TRANSITIONAL_REFRESH_MS
        : false,
  });
}

export function useMemory(id: string): UseQueryResult<Memory, ApiError> {
  return useQuery<Memory, ApiError>({
    queryKey: identityMemoryKeys.memory(id),
    queryFn: () => getMemory(id),
    refetchInterval: (query) =>
      isMemoryChanging(query.state.data?.status ?? null) ? TRANSITIONAL_REFRESH_MS : false,
  });
}

/** A new execution role shows up in the role picker of every AgentCore form. */
export function useCreateMemory() {
  return useAgentCoreMutation(
    ({ role, ...input }: WithOptionalRole<CreateMemoryInput, 'executionRoleArn'>) =>
      saveWithOptionalRole(role, (executionRoleArn) =>
        createMemory({ ...input, executionRoleArn }),
      ),
    () => [MEMORIES_KEY, agentCoreKeys.serviceRoles],
  );
}

export function useUpdateMemory(id: string) {
  return useAgentCoreMutation(
    (input: UpdateMemoryInput) => updateMemory(id, input),
    () => [MEMORIES_KEY],
  );
}

/**
 * The deleted memory stays listed as Deleting for a second, so its own key is refreshed too. Its
 * events and records are gone at once.
 */
export function useDeleteMemories() {
  return useAgentCoreMutation(
    deleteMemories,
    () => [MEMORIES_KEY],
    (ids: string[]) => ids.map(identityMemoryKeys.memoryContents),
  );
}

export function useBatchEvaluations(): UseQueryResult<BatchEvaluation[], ApiError> {
  return useQuery<BatchEvaluation[], ApiError>({
    queryKey: identityMemoryKeys.evaluationList,
    queryFn: listBatchEvaluations,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((evaluation) => isEvaluationRunning(evaluation.status))
        ? TRANSITIONAL_REFRESH_MS
        : false,
  });
}

export function useBatchEvaluation(id: string): UseQueryResult<BatchEvaluation, ApiError> {
  return useQuery<BatchEvaluation, ApiError>({
    queryKey: identityMemoryKeys.evaluation(id),
    queryFn: () => getBatchEvaluation(id),
    refetchInterval: (query) =>
      isEvaluationRunning(query.state.data?.status ?? null) ? TRANSITIONAL_REFRESH_MS : false,
  });
}

export function useStartBatchEvaluation() {
  return useAgentCoreMutation(startBatchEvaluation, () => [EVALUATIONS_KEY]);
}

export function useStopBatchEvaluation() {
  return useAgentCoreMutation(stopBatchEvaluation, () => [EVALUATIONS_KEY]);
}

export function useDeleteBatchEvaluations() {
  return useAgentCoreMutation(
    deleteBatchEvaluations,
    () => [EVALUATIONS_KEY],
    (ids) => ids.map((id) => identityMemoryKeys.evaluation(id)),
  );
}

export function useKnowledgeBases(): UseQueryResult<KnowledgeBaseSummary[], ApiError> {
  return useQuery<KnowledgeBaseSummary[], ApiError>({
    queryKey: identityMemoryKeys.knowledgeBaseList,
    queryFn: listKnowledgeBases,
  });
}
