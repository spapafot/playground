import {
  type ApiKeyCredentialProviderItem,
  CreateApiKeyCredentialProviderCommand,
  DeleteApiKeyCredentialProviderCommand,
  GetApiKeyCredentialProviderCommand,
  ListApiKeyCredentialProvidersCommand,
  UpdateApiKeyCredentialProviderCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listOf, toIsoString } from '../identity-memory/identity-memory-format.js';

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
}

export interface CreateApiKeyInput {
  name: string;
  apiKey: string;
}

export interface UpdateApiKeyInput {
  apiKey: string;
  /** From the provider that the page was opened with. Every save gives it a new date. */
  loaded?: { updatedAt: string | null };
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

export async function getApiKey(context: AgentCoreContext, name: string): Promise<ApiKeyDto> {
  const response = await context.control().send(new GetApiKeyCredentialProviderCommand({ name }));
  return {
    ...toSummaryDto(response),
    secretArn: response.apiKeySecretArn?.secretArn ?? null,
    secretSource: response.apiKeySecretSource ?? null,
    secretJsonKey: response.apiKeySecretJsonKey ?? null,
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
    const { updatedAt } = await getApiKey(context, name);
    assertLoadedState(`API key ${name}`, loaded, { updatedAt });
  }
  await context.control().send(new UpdateApiKeyCredentialProviderCommand({ name, apiKey }));
  return getApiKey(context, name);
}

export async function deleteApiKey(context: AgentCoreContext, name: string): Promise<void> {
  await context.control().send(new DeleteApiKeyCredentialProviderCommand({ name }));
}
