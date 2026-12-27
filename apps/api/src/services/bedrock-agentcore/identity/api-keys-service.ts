import {
  type ApiKeyCredentialProviderItem,
  CreateApiKeyCredentialProviderCommand,
  DeleteApiKeyCredentialProviderCommand,
  GetApiKeyCredentialProviderCommand,
  ListApiKeyCredentialProvidersCommand,
  UpdateApiKeyCredentialProviderCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { DescribeSecretCommand, ResourceNotFoundException } from '@aws-sdk/client-secrets-manager';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listOf, toIsoString } from '../identity-memory/identity-memory-format.js';

const CURRENT_VERSION = 'AWSCURRENT';

export interface ApiKeySummaryDto {
  name: string;
  arn: string;
  createdAt: string | null;
  updatedAt: string | null;
}

/** The key itself is never returned; it lives in Secrets Manager. */
export interface ApiKeyDto extends ApiKeySummaryDto {
  secretArn: string | null;
  /** MANAGED, or EXTERNAL for a secret that the user keeps in Secrets Manager. */
  secretSource: string | null;
  /** The key of an external secret that holds the API key. */
  secretJsonKey: string | null;
  /** Every new value of the secret gets a new ID. Null when the secret does not exist. */
  secretVersionId: string | null;
}

/** Tells one stored key from another without its value. */
export type StoredKeyDto = Pick<ApiKeyDto, 'secretArn' | 'secretJsonKey' | 'secretVersionId'>;

export interface CreateApiKeyInput {
  name: string;
  apiKey: string;
}

export interface UpdateApiKeyInput {
  apiKey: string;
  /**
   * Where the key was when the page was opened. The date of the provider would not do: it stays
   * the same when the key is replaced.
   */
  loaded?: StoredKeyDto;
}

function toSummaryDto(item: ApiKeyCredentialProviderItem): ApiKeySummaryDto {
  return {
    name: item.name ?? '',
    arn: item.credentialProviderArn ?? '',
    createdAt: toIsoString(item.createdTime),
    updatedAt: toIsoString(item.lastUpdatedTime),
  };
}

export async function listApiKeys(context: AgentCoreContext): Promise<ApiKeySummaryDto[]> {
  const apiKeys: ApiKeySummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .control()
      .send(new ListApiKeyCredentialProvidersCommand({ nextToken }));
    apiKeys.push(...listOf(response.credentialProviders).map(toSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return apiKeys;
}

async function readCurrentVersionId(
  context: AgentCoreContext,
  secretArn: string,
): Promise<string | null> {
  try {
    const { VersionIdsToStages = {} } = await context
      .secrets()
      .send(new DescribeSecretCommand({ SecretId: secretArn }));
    const current = Object.entries(VersionIdsToStages).find(([, stages]) =>
      stages.includes(CURRENT_VERSION),
    );
    return current?.[0] ?? null;
  } catch (error) {
    if (error instanceof ResourceNotFoundException) return null;
    throw error;
  }
}

export async function getApiKey(context: AgentCoreContext, name: string): Promise<ApiKeyDto> {
  const response = await context.control().send(new GetApiKeyCredentialProviderCommand({ name }));
  const secretArn = response.apiKeySecretArn?.secretArn ?? null;
  return {
    ...toSummaryDto(response),
    secretArn,
    secretSource: response.apiKeySecretSource ?? null,
    secretJsonKey: response.apiKeySecretJsonKey ?? null,
    secretVersionId: secretArn ? await readCurrentVersionId(context, secretArn) : null,
  };
}

/** Answers the provider as Get reads it, with its dates. */
export async function createApiKey(
  context: AgentCoreContext,
  { name, apiKey }: CreateApiKeyInput,
): Promise<ApiKeyDto> {
  await context.control().send(new CreateApiKeyCredentialProviderCommand({ name, apiKey }));
  return getApiKey(context, name);
}

/** A key entered for a provider with an external secret moves it to a secret of AgentCore. */
export async function updateApiKey(
  context: AgentCoreContext,
  name: string,
  { apiKey, loaded }: UpdateApiKeyInput,
): Promise<ApiKeyDto> {
  if (loaded) {
    const { secretArn, secretJsonKey, secretVersionId } = await getApiKey(context, name);
    assertLoadedState(`API key ${name}`, loaded, { secretArn, secretJsonKey, secretVersionId });
  }
  await context.control().send(new UpdateApiKeyCredentialProviderCommand({ name, apiKey }));
  return getApiKey(context, name);
}

export async function deleteApiKey(context: AgentCoreContext, name: string): Promise<void> {
  await context.control().send(new DeleteApiKeyCredentialProviderCommand({ name }));
}
