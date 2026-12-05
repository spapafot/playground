import {
  CreateOauth2CredentialProviderCommand,
  DeleteOauth2CredentialProviderCommand,
  GetOauth2CredentialProviderCommand,
  type GetOauth2CredentialProviderResponse,
  GetTokenVaultCommand,
  type GetTokenVaultResponse,
  ListOauth2CredentialProvidersCommand,
  type Oauth2CredentialProviderItem,
  type Oauth2Discovery,
  type Oauth2ProviderConfigInput,
  type Oauth2ProviderConfigOutput,
  SetTokenVaultCMKCommand,
  UpdateOauth2CredentialProviderCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listOf, toIsoString } from './identity-memory-format.js';

/** The vendors with their own configuration member, plus Custom (discovery URL or metadata). */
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

export const TOKEN_VAULT_KEY_TYPES = ['ServiceManagedKey', 'CustomerManagedKey'] as const;
export type TokenVaultKeyType = (typeof TOKEN_VAULT_KEY_TYPES)[number];

export interface AuthorizationServerMetadataDto {
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  responseTypes: string[];
}

export interface OAuthClientSummaryDto {
  name: string;
  arn: string;
  vendor: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/** The client secret itself is never returned; it lives in Secrets Manager. */
export interface OAuthClientDto extends OAuthClientSummaryDto {
  status: string | null;
  failureReason: string | null;
  clientId: string | null;
  discoveryUrl: string | null;
  authorizationServerMetadata: AuthorizationServerMetadataDto | null;
  callbackUrl: string | null;
  clientSecretArn: string | null;
}

export interface AuthorizationServerMetadataInput {
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
}

export interface OAuthClientConfigInput {
  vendor: OAuthVendor;
  clientId: string;
  clientSecret: string;
  /** Microsoft only. */
  tenantId?: string;
  /** Custom only: one of discoveryUrl and authorizationServerMetadata. */
  discoveryUrl?: string;
  authorizationServerMetadata?: AuthorizationServerMetadataInput;
}

export interface CreateOAuthClientInput extends OAuthClientConfigInput {
  name: string;
}

export interface TokenVaultDto {
  id: string;
  keyType: string | null;
  kmsKeyArn: string | null;
  lastModifiedAt: string | null;
}

export interface SetTokenVaultKeyInput {
  keyType: TokenVaultKeyType;
  kmsKeyArn?: string;
}

interface ConfigOutputMember {
  clientId?: string;
  oauthDiscovery?: Oauth2Discovery;
}

/** Every vendor member of the output union has the same shape: a client id and the discovery. */
function readConfigOutput(output: Oauth2ProviderConfigOutput | undefined): ConfigOutputMember {
  if (!output) return {};
  const member = Object.entries(output).find(([key]) => key !== '$unknown')?.[1];
  return (member ?? {}) as ConfigOutputMember;
}

function toMetadataDto(
  discovery: Oauth2Discovery | undefined,
): AuthorizationServerMetadataDto | null {
  const metadata = discovery?.authorizationServerMetadata;
  if (!metadata) return null;
  return {
    issuer: metadata.issuer ?? '',
    authorizationEndpoint: metadata.authorizationEndpoint ?? '',
    tokenEndpoint: metadata.tokenEndpoint ?? '',
    responseTypes: listOf(metadata.responseTypes),
  };
}

export function toOAuthClientSummaryDto(item: Oauth2CredentialProviderItem): OAuthClientSummaryDto {
  return {
    name: item.name ?? '',
    arn: item.credentialProviderArn ?? '',
    vendor: item.credentialProviderVendor ?? null,
    createdAt: toIsoString(item.createdTime),
    updatedAt: toIsoString(item.lastUpdatedTime),
  };
}

export function toOAuthClientDto(response: GetOauth2CredentialProviderResponse): OAuthClientDto {
  const config = readConfigOutput(response.oauth2ProviderConfigOutput);
  return {
    name: response.name ?? '',
    arn: response.credentialProviderArn ?? '',
    vendor: response.credentialProviderVendor ?? null,
    createdAt: toIsoString(response.createdTime),
    updatedAt: toIsoString(response.lastUpdatedTime),
    status: response.status ?? null,
    failureReason: response.failureReason ?? null,
    clientId: config.clientId ?? null,
    discoveryUrl: config.oauthDiscovery?.discoveryUrl ?? null,
    authorizationServerMetadata: toMetadataDto(config.oauthDiscovery),
    callbackUrl: response.callbackUrl ?? null,
    clientSecretArn: response.clientSecretArn?.secretArn ?? null,
  };
}

function customDiscovery(input: OAuthClientConfigInput): Oauth2Discovery {
  if (input.authorizationServerMetadata) {
    return { authorizationServerMetadata: input.authorizationServerMetadata };
  }
  return { discoveryUrl: input.discoveryUrl ?? '' };
}

/** The configuration member the vendor needs; another member answers 400. */
export function toProviderConfigInput(input: OAuthClientConfigInput): Oauth2ProviderConfigInput {
  const credentials = { clientId: input.clientId, clientSecret: input.clientSecret };
  switch (input.vendor) {
    case 'GoogleOauth2':
      return { googleOauth2ProviderConfig: credentials };
    case 'GithubOauth2':
      return { githubOauth2ProviderConfig: credentials };
    case 'SlackOauth2':
      return { slackOauth2ProviderConfig: credentials };
    case 'SalesforceOauth2':
      return { salesforceOauth2ProviderConfig: credentials };
    case 'MicrosoftOauth2':
      return { microsoftOauth2ProviderConfig: { ...credentials, tenantId: input.tenantId } };
    case 'AtlassianOauth2':
      return { atlassianOauth2ProviderConfig: credentials };
    case 'LinkedinOauth2':
      return { linkedinOauth2ProviderConfig: credentials };
    case 'CustomOauth2':
      return {
        customOauth2ProviderConfig: { ...credentials, oauthDiscovery: customDiscovery(input) },
      };
  }
}

export async function listOAuthClients(
  context: AgentCoreContext,
): Promise<OAuthClientSummaryDto[]> {
  const clients: OAuthClientSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .control()
      .send(new ListOauth2CredentialProvidersCommand({ nextToken }));
    clients.push(...listOf(response.credentialProviders).map(toOAuthClientSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return clients;
}

export async function getOAuthClient(
  context: AgentCoreContext,
  name: string,
): Promise<OAuthClientDto> {
  const response = await context.control().send(new GetOauth2CredentialProviderCommand({ name }));
  return toOAuthClientDto(response);
}

/** Answers the provider as Get reads it, with its dates. */
export async function createOAuthClient(
  context: AgentCoreContext,
  input: CreateOAuthClientInput,
): Promise<OAuthClientDto> {
  await context.control().send(
    new CreateOauth2CredentialProviderCommand({
      name: input.name,
      credentialProviderVendor: input.vendor,
      oauth2ProviderConfigInput: toProviderConfigInput(input),
    }),
  );
  return getOAuthClient(context, input.name);
}

/** UpdateOauth2CredentialProvider takes the whole configuration, the secret included. */
export async function updateOAuthClient(
  context: AgentCoreContext,
  name: string,
  input: OAuthClientConfigInput,
): Promise<OAuthClientDto> {
  await context.control().send(
    new UpdateOauth2CredentialProviderCommand({
      name,
      credentialProviderVendor: input.vendor,
      oauth2ProviderConfigInput: toProviderConfigInput(input),
    }),
  );
  return getOAuthClient(context, name);
}

export async function deleteOAuthClient(context: AgentCoreContext, name: string): Promise<void> {
  await context.control().send(new DeleteOauth2CredentialProviderCommand({ name }));
}

export function toTokenVaultDto(response: GetTokenVaultResponse): TokenVaultDto {
  return {
    id: response.tokenVaultId ?? '',
    keyType: response.kmsConfiguration?.keyType ?? null,
    kmsKeyArn: response.kmsConfiguration?.kmsKeyArn ?? null,
    lastModifiedAt: toIsoString(response.lastModifiedDate),
  };
}

/** The account's default token vault. */
export async function getTokenVault(context: AgentCoreContext): Promise<TokenVaultDto> {
  return toTokenVaultDto(await context.control().send(new GetTokenVaultCommand({})));
}

/** The emulator accepts any KMS key ARN; it does not check that the key exists. */
export async function setTokenVaultKey(
  context: AgentCoreContext,
  input: SetTokenVaultKeyInput,
): Promise<TokenVaultDto> {
  const kmsKeyArn = input.keyType === 'CustomerManagedKey' ? input.kmsKeyArn : undefined;
  const response = await context
    .control()
    .send(new SetTokenVaultCMKCommand({ kmsConfiguration: { keyType: input.keyType, kmsKeyArn } }));
  return toTokenVaultDto(response);
}
