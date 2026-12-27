import { identityApiPaths } from './identity-api';
import type { ApiKey, WorkloadIdentity } from './identity-types';

export const KEY_NAME = 'lc-search-key';
export const IDENTITY_NAME = 'lc-ci-agent';
export const KEY_UPDATED_AT = '2026-12-21T10:00:00.000Z';

const API_BASE = '/api';
const VAULT_ARN = 'arn:aws:bedrock-agentcore:us-east-1:000000000000:token-vault/default';

export const IDENTITY_API = {
  apiKeys: API_BASE + identityApiPaths.apiKeys,
  apiKey: API_BASE + identityApiPaths.apiKey(KEY_NAME),
  workloadIdentities: API_BASE + identityApiPaths.workloadIdentities,
  workloadIdentity: API_BASE + identityApiPaths.workloadIdentity(IDENTITY_NAME),
};

export function createApiKey(overrides: Partial<ApiKey> = {}): ApiKey {
  return {
    name: KEY_NAME,
    arn: `${VAULT_ARN}/apikeycredentialprovider/${KEY_NAME}`,
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: KEY_UPDATED_AT,
    secretArn: 'arn:aws:secretsmanager:us-east-1:000000000000:secret:lc-managed-secret',
    secretSource: 'MANAGED',
    secretJsonKey: null,
    ...overrides,
  };
}

export function createWorkloadIdentity(
  overrides: Partial<WorkloadIdentity> = {},
): WorkloadIdentity {
  return {
    name: IDENTITY_NAME,
    arn: `arn:aws:bedrock-agentcore:us-east-1:000000000000:workload-identity-directory/default/workload-identity/${IDENTITY_NAME}`,
    allowedReturnUrls: ['https://a.example.com/callback', 'https://b.example.com/callback'],
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-21T10:00:00.000Z',
    ...overrides,
  };
}
