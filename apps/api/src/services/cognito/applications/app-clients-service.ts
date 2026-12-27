import {
  AddUserPoolClientSecretCommand,
  type CognitoIdentityProviderClient,
  CreateUserPoolClientCommand,
  type ExplicitAuthFlowsType,
  DeleteUserPoolClientCommand,
  DeleteUserPoolClientSecretCommand,
  DescribeUserPoolClientCommand,
  DescribeUserPoolCommand,
  ListUserPoolClientSecretsCommand,
  paginateListIdentityProviders,
  paginateListUserPoolClients,
  type TokenValidityUnitsType,
  type UserPoolClientType,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  applyListEdit,
  assertLoadedState,
  changedSinceOpenedError,
} from '../../shared/loaded-state.js';
import { given } from '../given.js';
import { toUserAttributes } from '../user-pool-mappers.js';
import { updateUserPoolClient, type UserPoolClientChanges } from '../user-pool-update.js';
import {
  type AppClientDetail,
  type AppClientSummary,
  type ClientSecretSummary,
  type CreatedClientSecret,
  type OAuthFlow,
  type TokenValidities,
  toAppClientDetail,
  toAppClientSummary,
  toClientSecretSummary,
} from './app-client-mappers.js';

/** ListUserPoolClients and ListIdentityProviders take at most 60 per page. */
const LIST_PAGE_SIZE = 60;

/** Every setting the create and edit pages change; a missing member keeps its value. */
export interface AppClientSettings {
  clientName?: string;
  explicitAuthFlows?: ExplicitAuthFlowsType[];
  tokenValidity?: Partial<TokenValidities>;
  authSessionValidityMinutes?: number;
  enableTokenRevocation?: boolean;
  preventUserExistenceErrors?: boolean;
  callbackUrls?: string[];
  logoutUrls?: string[];
  supportedIdentityProviders?: string[];
  /** An empty list switches the OAuth flows off, and with them the scopes. */
  allowedOAuthFlows?: OAuthFlow[];
  allowedOAuthScopes?: string[];
  readAttributes?: string[];
  writeAttributes?: string[];
}

const LIST_SETTINGS = [
  'explicitAuthFlows',
  'callbackUrls',
  'logoutUrls',
  'supportedIdentityProviders',
  'readAttributes',
  'writeAttributes',
] as const;

/** Grant types without scopes mean nothing, and Cognito keeps both in an order of its own. */
const OAUTH_SETTINGS = ['allowedOAuthFlows', 'allowedOAuthScopes'] as const;

const TOKENS = ['refreshToken', 'accessToken', 'idToken'] as const;

type ClientLists = Record<(typeof LIST_SETTINGS)[number], string[]>;

/**
 * What a form was opened with. The lists tell what the user changed in them; the OAuth settings
 * and each token's duration with its unit must still be the same.
 */
export type LoadedClientSettings = Partial<
  ClientLists & Record<(typeof OAUTH_SETTINGS)[number], string[]>
> & { tokenValidity?: Partial<TokenValidities> };

export interface CreateAppClientInput extends AppClientSettings {
  clientName: string;
  generateSecret: boolean;
}

export interface IdentityProviderOption {
  providerName: string;
  providerType: string;
}

function toOAuthChanges(settings: AppClientSettings): UserPoolClientChanges {
  const flows = settings.allowedOAuthFlows;
  if (flows === undefined) {
    return settings.allowedOAuthScopes === undefined
      ? {}
      : { AllowedOAuthScopes: settings.allowedOAuthScopes };
  }
  const oauthIsOn = flows.length > 0;
  return {
    AllowedOAuthFlowsUserPoolClient: oauthIsOn,
    AllowedOAuthFlows: flows,
    AllowedOAuthScopes: oauthIsOn ? (settings.allowedOAuthScopes ?? []) : [],
  };
}

function toTokenValidityChanges(
  tokenValidity: Partial<TokenValidities> | undefined,
  currentUnits: TokenValidityUnitsType | undefined,
): UserPoolClientChanges {
  if (!tokenValidity) return {};
  const { refreshToken, accessToken, idToken } = tokenValidity;
  return {
    ...given({
      RefreshTokenValidity: refreshToken?.value,
      AccessTokenValidity: accessToken?.value,
      IdTokenValidity: idToken?.value,
    }),
    TokenValidityUnits: {
      ...currentUnits,
      ...given({
        RefreshToken: refreshToken?.unit,
        AccessToken: accessToken?.unit,
        IdToken: idToken?.unit,
      }),
    },
  };
}

/** The SDK members for the settings that are present; absent settings are left out. */
export function toClientChanges(
  settings: AppClientSettings,
  currentUnits?: TokenValidityUnitsType,
): UserPoolClientChanges {
  const changes: UserPoolClientChanges = {
    ...toTokenValidityChanges(settings.tokenValidity, currentUnits),
    ...toOAuthChanges(settings),
  };
  if (settings.clientName !== undefined) changes.ClientName = settings.clientName;
  if (settings.explicitAuthFlows !== undefined) {
    changes.ExplicitAuthFlows = settings.explicitAuthFlows;
  }
  if (settings.authSessionValidityMinutes !== undefined) {
    changes.AuthSessionValidity = settings.authSessionValidityMinutes;
  }
  if (settings.enableTokenRevocation !== undefined) {
    changes.EnableTokenRevocation = settings.enableTokenRevocation;
  }
  if (settings.preventUserExistenceErrors !== undefined) {
    changes.PreventUserExistenceErrors = settings.preventUserExistenceErrors ? 'ENABLED' : 'LEGACY';
  }
  if (settings.callbackUrls !== undefined) changes.CallbackURLs = settings.callbackUrls;
  if (settings.logoutUrls !== undefined) changes.LogoutURLs = settings.logoutUrls;
  if (settings.supportedIdentityProviders !== undefined) {
    changes.SupportedIdentityProviders = settings.supportedIdentityProviders;
  }
  if (settings.readAttributes !== undefined) changes.ReadAttributes = settings.readAttributes;
  if (settings.writeAttributes !== undefined) changes.WriteAttributes = settings.writeAttributes;
  return changes;
}

export async function listAppClients(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<AppClientSummary[]> {
  const appClients: AppClientSummary[] = [];
  const pages = paginateListUserPoolClients(
    { client, pageSize: LIST_PAGE_SIZE },
    { UserPoolId: userPoolId, MaxResults: LIST_PAGE_SIZE },
  );
  for await (const page of pages) {
    appClients.push(...(page.UserPoolClients ?? []).map(toAppClientSummary));
  }
  return appClients;
}

async function describeAppClient(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  clientId: string,
): Promise<UserPoolClientType> {
  const { UserPoolClient } = await client.send(
    new DescribeUserPoolClientCommand({ UserPoolId: userPoolId, ClientId: clientId }),
  );
  if (!UserPoolClient) throw new Error(`DescribeUserPoolClient returned no client ${clientId}.`);
  return UserPoolClient;
}

export async function getAppClient(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  clientId: string,
): Promise<AppClientDetail> {
  return toAppClientDetail(await describeAppClient(client, userPoolId, clientId));
}

/** Null for a public client. Only "Show client secret" asks for it. */
export async function getClientSecret(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  clientId: string,
): Promise<string | null> {
  return (await describeAppClient(client, userPoolId, clientId)).ClientSecret ?? null;
}

export async function createAppClient(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  input: CreateAppClientInput,
): Promise<AppClientDetail> {
  const { UserPoolClient } = await client.send(
    new CreateUserPoolClientCommand({
      ...toClientChanges(input),
      UserPoolId: userPoolId,
      ClientName: input.clientName,
      GenerateSecret: input.generateSecret,
    }),
  );
  if (!UserPoolClient) throw new Error('CreateUserPoolClient returned no client.');
  return toAppClientDetail(UserPoolClient);
}

function changesAttributePermissions(settings: AppClientSettings): boolean {
  return settings.readAttributes !== undefined || settings.writeAttributes !== undefined;
}

/** Cognito sets these itself, so no app client can write them. */
const NEVER_WRITABLE = ['email_verified', 'phone_number_verified'];

type AttributePermissions = Pick<ClientLists, 'readAttributes' | 'writeAttributes'>;

/** What a client without lists of its own has access to; "sub" is always readable. */
async function getFullPermissions(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<AttributePermissions> {
  const { UserPool } = await client.send(new DescribeUserPoolCommand({ UserPoolId: userPoolId }));
  const attributes = toUserAttributes(UserPool?.SchemaAttributes).flatMap(
    ({ Name, DeveloperOnlyAttribute, Mutable }) =>
      Name && Name !== 'sub' && !DeveloperOnlyAttribute ? [{ name: Name, mutable: Mutable }] : [],
  );
  return {
    readAttributes: attributes.map(({ name }) => name),
    writeAttributes: attributes
      .filter(({ name, mutable }) => mutable !== false && !NEVER_WRITABLE.includes(name))
      .map(({ name }) => name),
  };
}

function assertLoadedUnits(
  settings: AppClientSettings,
  loaded: LoadedClientSettings,
  current: AppClientDetail,
): void {
  if (OAUTH_SETTINGS.some((name) => settings[name] !== undefined)) {
    for (const name of OAUTH_SETTINGS) {
      const subject = `The OAuth 2.0 settings of ${current.clientName}`;
      assertLoadedState(subject, loaded[name]?.toSorted(), current[name].toSorted());
    }
  }
  for (const token of TOKENS) {
    if (settings.tokenValidity?.[token]) {
      const subject = `The token expiration of ${current.clientName}`;
      assertLoadedState(subject, loaded.tokenValidity?.[token], current.tokenValidity[token]);
    }
  }
}

/** Applies to the client's lists only what the user changed since the form was opened. */
function withListEdits(
  settings: AppClientSettings,
  loaded: LoadedClientSettings,
  current: ClientLists,
): AppClientSettings {
  const lists = LIST_SETTINGS.flatMap((name) => {
    const desired = settings[name];
    if (desired === undefined) return [];
    return [[name, applyListEdit(current[name], loaded[name] ?? current[name], desired)]];
  });
  return { ...settings, ...Object.fromEntries(lists) };
}

function toUpdateChanges(
  settings: AppClientSettings,
  loaded: LoadedClientSettings,
  stored: UserPoolClientType,
  fullPermissions: AttributePermissions,
): UserPoolClientChanges {
  const detail = toAppClientDetail(stored);
  assertLoadedUnits(settings, loaded, detail);
  const current = {
    ...detail,
    readAttributes: detail.readAttributes ?? fullPermissions.readAttributes,
    writeAttributes: detail.writeAttributes ?? fullPermissions.writeAttributes,
  };
  const edited = withListEdits(settings, loaded, current);
  if (edited.readAttributes?.length === 0 || edited.writeAttributes?.length === 0) {
    // Cognito reads an empty list as "every attribute", the opposite of what was asked for
    throw changedSinceOpenedError(`The attribute permissions of ${detail.clientName}`);
  }
  // Changed flows go out with the scopes, which stay when the request does not name them
  const changes = toClientChanges(
    edited.allowedOAuthFlows
      ? { allowedOAuthScopes: current.allowedOAuthScopes, ...edited }
      : edited,
    stored.TokenValidityUnits,
  );
  const defaultUrl = stored.DefaultRedirectURI;
  if (defaultUrl && changes.CallbackURLs && !changes.CallbackURLs.includes(defaultUrl)) {
    // Cognito refuses a default redirect URI that is not one of the callback URLs
    changes.DefaultRedirectURI = undefined;
  }
  return changes;
}

/**
 * Saves through updateUserPoolClient, which keeps every setting the request leaves out. Without
 * `loaded`, a list in the request replaces the client's own.
 */
export async function updateAppClient(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  clientId: string,
  settings: AppClientSettings,
  loaded: LoadedClientSettings = {},
): Promise<AppClientDetail> {
  const fullPermissions = changesAttributePermissions(settings)
    ? await getFullPermissions(client, userPoolId)
    : { readAttributes: [], writeAttributes: [] };
  const updated = await updateUserPoolClient(client, userPoolId, clientId, (stored) =>
    toUpdateChanges(settings, loaded, stored, fullPermissions),
  );
  return toAppClientDetail(updated);
}

export async function deleteAppClient(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  clientId: string,
): Promise<void> {
  await client.send(
    new DeleteUserPoolClientCommand({ UserPoolId: userPoolId, ClientId: clientId }),
  );
}

export async function listClientSecrets(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  clientId: string,
): Promise<ClientSecretSummary[]> {
  const secrets: ClientSecretSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await client.send(
      new ListUserPoolClientSecretsCommand({
        UserPoolId: userPoolId,
        ClientId: clientId,
        NextToken: nextToken,
      }),
    );
    secrets.push(...(page.ClientSecrets ?? []).map(toClientSecretSummary));
    nextToken = page.NextToken;
  } while (nextToken);
  return secrets;
}

/** Cognito generates the value; it is only ever answered here. */
export async function addClientSecret(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  clientId: string,
): Promise<CreatedClientSecret> {
  const { ClientSecretDescriptor } = await client.send(
    new AddUserPoolClientSecretCommand({ UserPoolId: userPoolId, ClientId: clientId }),
  );
  if (!ClientSecretDescriptor) throw new Error('AddUserPoolClientSecret returned no secret.');
  return {
    ...toClientSecretSummary(ClientSecretDescriptor),
    clientSecretValue: ClientSecretDescriptor.ClientSecretValue ?? '',
  };
}

export async function deleteClientSecret(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  clientId: string,
  clientSecretId: string,
): Promise<void> {
  await client.send(
    new DeleteUserPoolClientSecretCommand({
      UserPoolId: userPoolId,
      ClientId: clientId,
      ClientSecretId: clientSecretId,
    }),
  );
}

/** The identity providers an app client can offer, besides the user pool directory. */
export async function listIdentityProviderOptions(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<IdentityProviderOption[]> {
  const providers: IdentityProviderOption[] = [];
  const pages = paginateListIdentityProviders(
    { client, pageSize: LIST_PAGE_SIZE },
    { UserPoolId: userPoolId, MaxResults: LIST_PAGE_SIZE },
  );
  for await (const page of pages) {
    for (const provider of page.Providers ?? []) {
      providers.push({
        providerName: provider.ProviderName ?? '',
        providerType: provider.ProviderType ?? '',
      });
    }
  }
  return providers;
}
