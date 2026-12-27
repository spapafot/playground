import type {
  BatchEvaluation,
  KnowledgeBaseSummary,
  Memory,
  OAuthClient,
  OAuthClientSummary,
  TokenVault,
} from './identity-memory-types';

const ACCOUNT = '000000000000';
const API_BASE = '/api/bedrock-agentcore';
export const CREATED_AT = '2026-11-20T20:52:57.489Z';
export const UPDATED_AT = '2026-11-20T21:10:00.000Z';
export const CLIENT_NAME = 'lc-google';
export const MEMORY_ID = 'lc_memory-kuobcachk8';
export const EVALUATION_ID = 'lc_eval-d409800014';
export const SEMANTIC_NAMESPACE = '/strategies/{memoryStrategyId}/actors/{actorId}';

export const API = {
  oauthClients: `${API_BASE}/oauth2-credential-providers`,
  oauthClient: (name: string) =>
    `${API_BASE}/oauth2-credential-providers/${encodeURIComponent(name)}`,
  tokenVault: `${API_BASE}/token-vault`,
  memories: `${API_BASE}/memories`,
  memory: (id: string) => `${API_BASE}/memories/${encodeURIComponent(id)}`,
  batchEvaluations: `${API_BASE}/batch-evaluations`,
  batchEvaluation: (id: string) => `${API_BASE}/batch-evaluations/${encodeURIComponent(id)}`,
  knowledgeBases: '/api/bedrock/knowledge-bases',
  serviceRoles: `${API_BASE}/service-roles`,
};

export function createOAuthClientSummary(
  overrides: Partial<OAuthClientSummary> = {},
): OAuthClientSummary {
  return {
    name: CLIENT_NAME,
    arn: `arn:aws:bedrock-agentcore:us-east-1:${ACCOUNT}:token-vault/default/oauth2credentialprovider/${CLIENT_NAME}`,
    vendor: 'GoogleOauth2',
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

export function createOAuthClient(overrides: Partial<OAuthClient> = {}): OAuthClient {
  return {
    ...createOAuthClientSummary(),
    status: 'READY',
    failureReason: null,
    clientId: 'lc-client-id',
    discoveryUrl: 'https://accounts.google.com/.well-known/openid-configuration',
    authorizationServerMetadata: null,
    callbackUrl: null,
    clientSecretArn: `arn:aws:secretsmanager:us-east-1:${ACCOUNT}:secret:bedrock-agentcore-identity/default/oauth2/${CLIENT_NAME}-abc123`,
    clientSecretSource: 'MANAGED',
    clientSecretJsonKey: null,
    needsClientSecret: true,
    otherSettings: [],
    ...overrides,
  };
}

export const TOKEN_VAULT: TokenVault = {
  id: 'default',
  keyType: 'ServiceManagedKey',
  kmsKeyArn: null,
  lastModifiedAt: UPDATED_AT,
};

export function createMemory(overrides: Partial<Memory> = {}): Memory {
  return {
    id: MEMORY_ID,
    arn: `arn:aws:bedrock-agentcore:us-east-1:${ACCOUNT}:memory/${MEMORY_ID}`,
    name: 'lc_memory',
    description: 'Team memory',
    status: 'ACTIVE',
    failureReason: null,
    eventExpiryDays: 30,
    executionRoleArn: null,
    encryptionKeyArn: null,
    managedBy: null,
    strategies: [
      {
        id: 'Semantic-bghfccas0a',
        name: 'SemanticMemory',
        type: 'SEMANTIC',
        description: null,
        namespaces: [SEMANTIC_NAMESPACE],
        status: 'ACTIVE',
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
      },
      {
        id: 'UserPref-nm8w4odqoi',
        name: 'UserPreferenceMemory',
        type: 'USER_PREFERENCE',
        description: 'Likes',
        namespaces: [SEMANTIC_NAMESPACE],
        status: 'ACTIVE',
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
      },
    ],
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

export function createBatchEvaluation(overrides: Partial<BatchEvaluation> = {}): BatchEvaluation {
  return {
    id: EVALUATION_ID,
    arn: `arn:aws:bedrock-agentcore:us-east-1:${ACCOUNT}:batch-evaluate/${EVALUATION_ID}`,
    name: 'lc_eval',
    description: 'Nightly run',
    status: 'COMPLETED',
    evaluatorIds: ['Builtin.Helpfulness', 'Builtin.Correctness'],
    dataSource: {
      serviceNames: ['lc_agent.DEFAULT'],
      logGroupNames: ['/aws/bedrock-agentcore/runtimes/lc'],
      logGroupNamePrefixes: [],
      sessionIds: ['session-1'],
    },
    results: null,
    errorDetails: [],
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

export function createKnowledgeBase(
  overrides: Partial<KnowledgeBaseSummary> = {},
): KnowledgeBaseSummary {
  return {
    id: 'KB00000001',
    name: 'lc-kb',
    description: null,
    status: 'ACTIVE',
    type: 'MANAGED',
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    dataSourceCount: 2,
    lastSyncedAt: null,
    lastSyncWarningCount: null,
    ...overrides,
  };
}
