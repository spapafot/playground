import { ApiError, request } from '../../../api/client';
import { AGENTCORE_API_PATH } from '../agentcore-api';
import type {
  BatchActionResult,
  BatchEvaluation,
  CreateMemoryInput,
  CreateOAuthClientInput,
  KnowledgeBaseSummary,
  Memory,
  OAuthClient,
  OAuthClientConfigInput,
  OAuthClientSummary,
  SetTokenVaultKeyInput,
  StartBatchEvaluationInput,
  TokenVault,
  UpdateMemoryInput,
} from './identity-memory-types';

const OAUTH_CLIENTS_PATH = `${AGENTCORE_API_PATH}/oauth2-credential-providers`;
const TOKEN_VAULT_PATH = `${AGENTCORE_API_PATH}/token-vault`;
const MEMORIES_PATH = `${AGENTCORE_API_PATH}/memories`;
const BATCH_EVALUATIONS_PATH = `${AGENTCORE_API_PATH}/batch-evaluations`;
/** Bedrock's route: AgentCore lists the same bedrock-agent knowledge bases. */
const BEDROCK_KNOWLEDGE_BASES_PATH = '/bedrock/knowledge-bases';

export function oauthClientApiPath(name: string): string {
  return `${OAUTH_CLIENTS_PATH}/${encodeURIComponent(name)}`;
}

export function memoryApiPath(id: string): string {
  return `${MEMORIES_PATH}/${encodeURIComponent(id)}`;
}

export function batchEvaluationApiPath(id: string): string {
  return `${BATCH_EVALUATIONS_PATH}/${encodeURIComponent(id)}`;
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError(0, 'UNKNOWN_ERROR', error instanceof Error ? error.message : String(error));
}

/** Runs one call per id; every id is attempted and the failures are reported one by one. */
async function forEachId(
  ids: readonly string[],
  action: (id: string) => Promise<void>,
): Promise<BatchActionResult> {
  const results = await Promise.allSettled(ids.map(action));
  const result: BatchActionResult = { succeeded: [], failures: [] };
  results.forEach((outcome, index) => {
    const id = ids[index] ?? '';
    if (outcome.status === 'fulfilled') result.succeeded.push(id);
    else result.failures.push({ id, error: toApiError(outcome.reason) });
  });
  return result;
}

export async function listOAuthClients(): Promise<OAuthClientSummary[]> {
  return (await request<{ credentialProviders: OAuthClientSummary[] }>(OAUTH_CLIENTS_PATH))
    .credentialProviders;
}

export async function getOAuthClient(name: string): Promise<OAuthClient> {
  return (await request<{ credentialProvider: OAuthClient }>(oauthClientApiPath(name)))
    .credentialProvider;
}

export async function createOAuthClient(input: CreateOAuthClientInput): Promise<OAuthClient> {
  const body = await request<{ credentialProvider: OAuthClient }>(OAUTH_CLIENTS_PATH, {
    method: 'POST',
    body: input,
  });
  return body.credentialProvider;
}

export async function updateOAuthClient(
  name: string,
  input: OAuthClientConfigInput,
): Promise<OAuthClient> {
  const body = await request<{ credentialProvider: OAuthClient }>(oauthClientApiPath(name), {
    method: 'PUT',
    body: input,
  });
  return body.credentialProvider;
}

export function deleteOAuthClients(names: readonly string[]): Promise<BatchActionResult> {
  return forEachId(names, (name) => request<void>(oauthClientApiPath(name), { method: 'DELETE' }));
}

export async function getTokenVault(): Promise<TokenVault> {
  return (await request<{ tokenVault: TokenVault }>(TOKEN_VAULT_PATH)).tokenVault;
}

export async function setTokenVaultKey(input: SetTokenVaultKeyInput): Promise<TokenVault> {
  const body = await request<{ tokenVault: TokenVault }>(TOKEN_VAULT_PATH, {
    method: 'PUT',
    body: input,
  });
  return body.tokenVault;
}

export async function listMemories(): Promise<Memory[]> {
  return (await request<{ memories: Memory[] }>(MEMORIES_PATH)).memories;
}

export async function getMemory(id: string): Promise<Memory> {
  return (await request<{ memory: Memory }>(memoryApiPath(id))).memory;
}

export async function createMemory(input: CreateMemoryInput): Promise<Memory> {
  return (await request<{ memory: Memory }>(MEMORIES_PATH, { method: 'POST', body: input })).memory;
}

export async function updateMemory(id: string, input: UpdateMemoryInput): Promise<Memory> {
  return (await request<{ memory: Memory }>(memoryApiPath(id), { method: 'PATCH', body: input }))
    .memory;
}

export function deleteMemories(ids: readonly string[]): Promise<BatchActionResult> {
  return forEachId(ids, (id) => request<void>(memoryApiPath(id), { method: 'DELETE' }));
}

export async function listBatchEvaluations(): Promise<BatchEvaluation[]> {
  return (await request<{ batchEvaluations: BatchEvaluation[] }>(BATCH_EVALUATIONS_PATH))
    .batchEvaluations;
}

export async function getBatchEvaluation(id: string): Promise<BatchEvaluation> {
  return (await request<{ batchEvaluation: BatchEvaluation }>(batchEvaluationApiPath(id)))
    .batchEvaluation;
}

export async function startBatchEvaluation(
  input: StartBatchEvaluationInput,
): Promise<BatchEvaluation> {
  const body = await request<{ batchEvaluation: BatchEvaluation }>(BATCH_EVALUATIONS_PATH, {
    method: 'POST',
    body: input,
  });
  return body.batchEvaluation;
}

export function stopBatchEvaluation(id: string): Promise<void> {
  return request<void>(`${batchEvaluationApiPath(id)}/stop`, { method: 'POST' });
}

export function deleteBatchEvaluations(ids: readonly string[]): Promise<BatchActionResult> {
  return forEachId(ids, (id) => request<void>(batchEvaluationApiPath(id), { method: 'DELETE' }));
}

export async function listKnowledgeBases(): Promise<KnowledgeBaseSummary[]> {
  return (await request<{ knowledgeBases: KnowledgeBaseSummary[] }>(BEDROCK_KNOWLEDGE_BASES_PATH))
    .knowledgeBases;
}
