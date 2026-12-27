import { request } from '../../../api/client';
import { AGENTCORE_API_PATH } from '../agentcore-api';
import type {
  ApiKey,
  ApiKeySummary,
  CreateApiKeyInput,
  CreateWorkloadIdentityInput,
  UpdateApiKeyInput,
  UpdateWorkloadIdentityInput,
  WorkloadIdentity,
  WorkloadIdentitySummary,
} from './identity-types';

/** The API paths of this area, also used by the page tests. */
export const identityApiPaths = {
  apiKeys: `${AGENTCORE_API_PATH}/api-key-credential-providers`,
  apiKey: (name: string) =>
    `${AGENTCORE_API_PATH}/api-key-credential-providers/${encodeURIComponent(name)}`,
  workloadIdentities: `${AGENTCORE_API_PATH}/workload-identities`,
  workloadIdentity: (name: string) =>
    `${AGENTCORE_API_PATH}/workload-identities/${encodeURIComponent(name)}`,
};

export async function listApiKeys(): Promise<ApiKeySummary[]> {
  return (await request<{ credentialProviders: ApiKeySummary[] }>(identityApiPaths.apiKeys))
    .credentialProviders;
}

export async function getApiKey(name: string): Promise<ApiKey> {
  return (await request<{ credentialProvider: ApiKey }>(identityApiPaths.apiKey(name)))
    .credentialProvider;
}

export async function createApiKey(input: CreateApiKeyInput): Promise<ApiKey> {
  const options = { method: 'POST', body: input } as const;
  return (await request<{ credentialProvider: ApiKey }>(identityApiPaths.apiKeys, options))
    .credentialProvider;
}

export async function updateApiKey(name: string, input: UpdateApiKeyInput): Promise<ApiKey> {
  const options = { method: 'PUT', body: input } as const;
  return (await request<{ credentialProvider: ApiKey }>(identityApiPaths.apiKey(name), options))
    .credentialProvider;
}

export function deleteApiKey(name: string): Promise<void> {
  return request<void>(identityApiPaths.apiKey(name), { method: 'DELETE' });
}

export async function listWorkloadIdentities(): Promise<WorkloadIdentitySummary[]> {
  const path = identityApiPaths.workloadIdentities;
  return (await request<{ workloadIdentities: WorkloadIdentitySummary[] }>(path))
    .workloadIdentities;
}

export async function getWorkloadIdentity(name: string): Promise<WorkloadIdentity> {
  const path = identityApiPaths.workloadIdentity(name);
  return (await request<{ workloadIdentity: WorkloadIdentity }>(path)).workloadIdentity;
}

export async function createWorkloadIdentity(
  input: CreateWorkloadIdentityInput,
): Promise<WorkloadIdentity> {
  const path = identityApiPaths.workloadIdentities;
  const options = { method: 'POST', body: input } as const;
  return (await request<{ workloadIdentity: WorkloadIdentity }>(path, options)).workloadIdentity;
}

export async function updateWorkloadIdentity(
  name: string,
  input: UpdateWorkloadIdentityInput,
): Promise<WorkloadIdentity> {
  const path = identityApiPaths.workloadIdentity(name);
  const options = { method: 'PATCH', body: input } as const;
  return (await request<{ workloadIdentity: WorkloadIdentity }>(path, options)).workloadIdentity;
}

export function deleteWorkloadIdentity(name: string): Promise<void> {
  return request<void>(identityApiPaths.workloadIdentity(name), { method: 'DELETE' });
}
