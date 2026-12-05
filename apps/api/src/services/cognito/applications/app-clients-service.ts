import {
  AddUserPoolClientSecretCommand,
  type CognitoIdentityProviderClient,
  CreateUserPoolClientCommand,
  type ExplicitAuthFlowsType,
  DeleteUserPoolClientCommand,
  DeleteUserPoolClientSecretCommand,
  DescribeUserPoolClientCommand,
  ListUserPoolClientSecretsCommand,
  paginateListIdentityProviders,
  paginateListUserPoolClients,
} from '@aws-sdk/client-cognito-identity-provider';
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
  /** All three together, so the units always describe every validity that is sent. */
  tokenValidity?: TokenValidities;
  authSessionValidityMinutes?: number;
  enableTokenRevocation?: boolean;
  preventUserExistenceErrors?: boolean;
  callbackUrls?: string[];
  logoutUrls?: string[];
  supportedIdentityProviders?: string[];
  /** An empty list switches the OAuth flows off, and with them the scopes. */
  allowedOAuthFlows?: OAuthFlow[];
  allowedOAuthScopes?: string[];
}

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

function toTokenValidityChanges(tokenValidity: TokenValidities | undefined): UserPoolClientChanges {
  if (!tokenValidity) return {};
  const { refreshToken, accessToken, idToken } = tokenValidity;
  return {
    RefreshTokenValidity: refreshToken.value,
    AccessTokenValidity: accessToken.value,
    IdTokenValidity: idToken.value,
    TokenValidityUnits: {
      RefreshToken: refreshToken.unit,
      AccessToken: accessToken.unit,
      IdToken: idToken.unit,
    },
  };
}

/** The SDK members for the settings that are present; absent settings are left out. */
export function toClientChanges(settings: AppClientSettings): UserPoolClientChanges {
  const changes: UserPoolClientChanges = {
    ...toTokenValidityChanges(settings.tokenValidity),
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

export async function getAppClient(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  clientId: string,
): Promise<AppClientDetail> {
  const { UserPoolClient } = await client.send(
    new DescribeUserPoolClientCommand({ UserPoolId: userPoolId, ClientId: clientId }),
  );
  if (!UserPoolClient) throw new Error(`DescribeUserPoolClient returned no client ${clientId}.`);
  return toAppClientDetail(UserPoolClient);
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

/** Saves through updateUserPoolClient, which keeps every setting the request leaves out. */
export async function updateAppClient(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  clientId: string,
  settings: AppClientSettings,
): Promise<AppClientDetail> {
  const updated = await updateUserPoolClient(
    client,
    userPoolId,
    clientId,
    toClientChanges(settings),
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
