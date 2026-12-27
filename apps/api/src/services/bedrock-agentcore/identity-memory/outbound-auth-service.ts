import {
  CreateOauth2CredentialProviderCommand,
  type CredentialProviderVendorType,
  type CustomOauth2ProviderConfigInput,
  type CustomOauth2ProviderConfigOutput,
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
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { withoutKeys } from '../shared/without-keys.js';
import { listOf, toIsoString } from './identity-memory-format.js';

const HTTP_BAD_REQUEST = 400;
const DISCOVERY_PATH = /\/\.well-known\/openid-configuration$/;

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
  /** MANAGED, or EXTERNAL for a secret that the user keeps in Secrets Manager. */
  clientSecretSource: string | null;
  /** The key of an external secret that holds the client secret. */
  clientSecretJsonKey: string | null;
  /** False when a save can leave the secret out: an external one, or a client without one. */
  needsClientSecret: boolean;
  /** Settings of a custom provider without a field of their own, by their SDK name. */
  otherSettings: string[];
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

/** The client ID, the secret and the provider belong together, so a save sends all of them. */
export interface UpdateOAuthClientInput extends Omit<
  OAuthClientConfigInput,
  'vendor' | 'clientId' | 'clientSecret'
> {
  /** One of OAUTH_VENDORS, or the vendor that the client already has. */
  vendor: string;
  /** Only a custom provider can do without one. */
  clientId?: string;
  /** Left out for a client that keeps its secret (see needsClientSecret). */
  clientSecret?: string;
  /** From the client that the page was opened with. Every save gives a client a new date. */
  loaded?: { updatedAt: string | null };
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
  /** The key that the dialog was opened with. */
  loaded?: Pick<TokenVaultDto, 'keyType' | 'kmsKeyArn'>;
}

type ConfigOutputMember = Partial<CustomOauth2ProviderConfigOutput>;

/** These prove who the client is without a client secret. */
const METHODS_WITHOUT_SECRET: readonly string[] = ['PRIVATE_KEY_JWT', 'AWS_IAM_ID_TOKEN_JWT'];
/** The authorization server metadata that has no field of its own. */
const OTHER_METADATA_KEYS = ['responseTypes', 'tokenEndpointAuthMethods'] as const;

/** Every vendor member of the output union has a client id and the discovery; Custom has more. */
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

function hasExternalSecret(client: GetOauth2CredentialProviderResponse): boolean {
  return client.clientSecretSource === 'EXTERNAL';
}

function needsClientSecret(
  client: GetOauth2CredentialProviderResponse,
  config: ConfigOutputMember,
): boolean {
  const method = config.clientAuthenticationMethod ?? '';
  return !hasExternalSecret(client) && !METHODS_WITHOUT_SECRET.includes(method);
}

/** What a custom provider holds besides the client ID and its authorization server. */
function customSettings(config: ConfigOutputMember) {
  return withoutKeys(config, ['clientId', 'oauthDiscovery']);
}

function otherSettingNames(config: ConfigOutputMember): string[] {
  const metadata = config.oauthDiscovery?.authorizationServerMetadata;
  return [
    ...Object.entries(customSettings(config))
      .filter(([, value]) => value !== undefined)
      .map(([key]) => key),
    ...OTHER_METADATA_KEYS.filter((key) => listOf(metadata?.[key]).length > 0),
  ];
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
    clientSecretSource: response.clientSecretSource ?? null,
    clientSecretJsonKey: response.clientSecretJsonKey ?? null,
    needsClientSecret: needsClientSecret(response, config),
    otherSettings: otherSettingNames(config),
  };
}

type ProviderInput = Omit<UpdateOAuthClientInput, 'loaded'>;
type ClientSecretMembers = Pick<
  CustomOauth2ProviderConfigInput,
  'clientSecret' | 'clientSecretConfig' | 'clientSecretSource'
>;

function customDiscovery(input: ProviderInput, stored?: Oauth2Discovery): Oauth2Discovery {
  if (input.authorizationServerMetadata) {
    return {
      authorizationServerMetadata: {
        ...stored?.authorizationServerMetadata,
        ...input.authorizationServerMetadata,
      },
    };
  }
  return { discoveryUrl: input.discoveryUrl ?? '' };
}

/** The authorization server of a vendor without a member of its own, as Get answered it. */
function includedServer(discovery: Oauth2Discovery | undefined) {
  const metadata = discovery?.authorizationServerMetadata;
  if (!metadata) return { issuer: discovery?.discoveryUrl?.replace(DISCOVERY_PATH, '') };
  return {
    issuer: metadata.issuer,
    authorizationEndpoint: metadata.authorizationEndpoint,
    tokenEndpoint: metadata.tokenEndpoint,
  };
}

/** The configuration member the vendor needs; another member answers 400. */
function toProviderConfigInput(
  input: ProviderInput,
  secret: ClientSecretMembers,
  /** The configuration that is changed: what a form does not have stays in it. */
  stored: ConfigOutputMember = {},
): Oauth2ProviderConfigInput {
  // The emulator refuses a missing client ID where a vendor needs one
  const credentials = { clientId: input.clientId, ...secret };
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
        customOauth2ProviderConfig: {
          ...customSettings(stored),
          ...credentials,
          oauthDiscovery: customDiscovery(input, stored.oauthDiscovery),
        },
      };
    default:
      return {
        includedOauth2ProviderConfig: { ...credentials, ...includedServer(stored.oauthDiscovery) },
      };
  }
}

function invalidInput(message: string): Error {
  return Object.assign(new Error(message), {
    name: 'ValidationException',
    $metadata: { httpStatusCode: HTTP_BAD_REQUEST },
  });
}

/** An update without a secret stores an empty one, so a managed secret must be entered again. */
function toUpdatedSecret(
  input: UpdateOAuthClientInput,
  stored: GetOauth2CredentialProviderResponse | null,
): ClientSecretMembers {
  if (input.clientSecret) return { clientSecret: input.clientSecret };
  if (stored && hasExternalSecret(stored)) {
    return {
      clientSecretSource: 'EXTERNAL',
      clientSecretConfig: {
        secretId: stored.clientSecretArn?.secretArn,
        jsonKey: stored.clientSecretJsonKey,
      },
    };
  }
  if (stored && !toOAuthClientDto(stored).needsClientSecret) return {};
  throw invalidInput('Enter the client secret. AgentCore does not keep the one it has.');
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
      oauth2ProviderConfigInput: toProviderConfigInput(input, { clientSecret: input.clientSecret }),
    }),
  );
  return getOAuthClient(context, input.name);
}

/** UpdateOauth2CredentialProvider clears what it is not sent, the secret included. */
export async function updateOAuthClient(
  context: AgentCoreContext,
  name: string,
  input: UpdateOAuthClientInput,
): Promise<OAuthClientDto> {
  const current = await context.control().send(new GetOauth2CredentialProviderCommand({ name }));
  const isSameVendor = input.vendor === current.credentialProviderVendor;
  if (!isSameVendor && !(OAUTH_VENDORS as readonly string[]).includes(input.vendor)) {
    throw invalidInput(`${input.vendor} is not a provider that this client can change to.`);
  }
  assertLoadedState(`OAuth client ${name}`, input.loaded, {
    updatedAt: toIsoString(current.lastUpdatedTime),
  });
  await context.control().send(
    new UpdateOauth2CredentialProviderCommand({
      name,
      credentialProviderVendor: input.vendor as CredentialProviderVendorType,
      oauth2ProviderConfigInput: toProviderConfigInput(
        input,
        toUpdatedSecret(input, isSameVendor ? current : null),
        isSameVendor ? readConfigOutput(current.oauth2ProviderConfigOutput) : {},
      ),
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
  if (input.loaded) {
    const { keyType, kmsKeyArn } = await getTokenVault(context);
    assertLoadedState('The KMS key of the token vault', input.loaded, { keyType, kmsKeyArn });
  }
  const kmsKeyArn = input.keyType === 'CustomerManagedKey' ? input.kmsKeyArn : undefined;
  const response = await context
    .control()
    .send(new SetTokenVaultCMKCommand({ kmsConfiguration: { keyType: input.keyType, kmsKeyArn } }));
  return toTokenVaultDto(response);
}
