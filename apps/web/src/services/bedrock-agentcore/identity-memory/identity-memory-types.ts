import type { ApiError } from '../../../api/client';

/** Shapes the identity-memory routes return (apps/api/src/services/bedrock-agentcore/identity-memory). */

export const OAUTH_VENDORS = [
  'GoogleOauth2',
  'GithubOauth2',
  'SlackOauth2',
  'SalesforceOauth2',
  'MicrosoftOauth2',
  'AtlassianOauth2',
  'LinkedinOauth2',
  'CustomOauth2',
] as const;
export type OAuthVendor = (typeof OAUTH_VENDORS)[number];

export interface OAuthClientSummary {
  name: string;
  arn: string;
  /** Any vendor the emulator knows, also ones Playground cannot create (OktaOauth2). */
  vendor: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface AuthorizationServerMetadata {
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  responseTypes: string[];
}

/** The client secret is never returned; only the ARN of the secret that holds it. */
export interface OAuthClient extends OAuthClientSummary {
  status: string | null;
  failureReason: string | null;
  clientId: string | null;
  discoveryUrl: string | null;
  authorizationServerMetadata: AuthorizationServerMetadata | null;
  callbackUrl: string | null;
  clientSecretArn: string | null;
}

export interface OAuthClientConfigInput {
  vendor: OAuthVendor;
  clientId: string;
  clientSecret: string;
  tenantId?: string;
  discoveryUrl?: string;
  authorizationServerMetadata?: {
    issuer: string;
    authorizationEndpoint: string;
    tokenEndpoint: string;
  };
}

export interface CreateOAuthClientInput extends OAuthClientConfigInput {
  name: string;
}

export type TokenVaultKeyType = 'ServiceManagedKey' | 'CustomerManagedKey';

export interface TokenVault {
  id: string;
  keyType: string | null;
  kmsKeyArn: string | null;
  lastModifiedAt: string | null;
}

export interface SetTokenVaultKeyInput {
  keyType: TokenVaultKeyType;
  kmsKeyArn?: string;
}

export const MEMORY_STRATEGY_TYPES = ['SEMANTIC', 'SUMMARIZATION', 'USER_PREFERENCE'] as const;
export type MemoryStrategyType = (typeof MEMORY_STRATEGY_TYPES)[number];

export interface MemoryStrategy {
  id: string;
  name: string;
  type: string | null;
  description: string | null;
  namespaces: string[];
  status: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface Memory {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  failureReason: string | null;
  eventExpiryDays: number | null;
  executionRoleArn: string | null;
  encryptionKeyArn: string | null;
  managedBy: string | null;
  strategies: MemoryStrategy[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface MemoryStrategyInput {
  type: MemoryStrategyType;
  name: string;
  description?: string;
  namespaces?: string[];
}

export interface CreateMemoryInput {
  name: string;
  description?: string;
  eventExpiryDays: number;
  executionRoleArn?: string;
  strategies: MemoryStrategyInput[];
}

export interface UpdateMemoryInput {
  description?: string;
  eventExpiryDays?: number;
  addStrategies?: MemoryStrategyInput[];
  modifyStrategies?: { id: string; description?: string; namespaces?: string[] }[];
  deleteStrategyIds?: string[];
}

export interface BatchEvaluationDataSource {
  serviceNames: string[];
  logGroupNames: string[];
  logGroupNamePrefixes: string[];
  sessionIds: string[];
}

export interface EvaluatorResult {
  evaluatorId: string;
  averageScore: number | null;
  totalEvaluated: number | null;
  totalFailed: number | null;
}

export interface BatchEvaluationResults {
  sessionsCompleted: number | null;
  sessionsInProgress: number | null;
  sessionsFailed: number | null;
  sessionsIgnored: number | null;
  totalSessions: number | null;
  evaluators: EvaluatorResult[];
}

export interface BatchEvaluation {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  evaluatorIds: string[];
  /** Null in the list; Get returns it. */
  dataSource: BatchEvaluationDataSource | null;
  results: BatchEvaluationResults | null;
  errorDetails: string[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface StartBatchEvaluationInput {
  name: string;
  description?: string;
  evaluatorIds: string[];
  serviceNames: string[];
  logGroupNames?: string[];
  logGroupNamePrefixes?: string[];
  sessionIds?: string[];
}

/** What GET /api/bedrock/knowledge-bases returns for each knowledge base (fields this page uses). */
export interface KnowledgeBaseSummary {
  id: string;
  name: string;
  description: string | null;
  status: string;
  type: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  dataSourceCount: number;
  lastSyncedAt: string | null;
  lastSyncWarningCount: number | null;
}

export interface BatchActionResult {
  succeeded: string[];
  failures: { id: string; error: ApiError }[];
}
