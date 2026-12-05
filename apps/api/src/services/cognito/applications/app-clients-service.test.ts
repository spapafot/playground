import {
  CognitoIdentityProviderClient,
  CreateUserPoolClientCommand,
  DescribeUserPoolClientCommand,
  ListUserPoolClientsCommand,
  UpdateUserPoolClientCommand,
  type UserPoolClientType,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { toAppClientDetail } from './app-client-mappers.js';
import {
  createAppClient,
  listAppClients,
  toClientChanges,
  updateAppClient,
} from './app-clients-service.js';

const POOL_ID = 'us-east-1_abc123';
const CLIENT_ID = 'client1';
const CREATED = new Date('2026-11-20T10:00:00.000Z');

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });

function createSdkClient(overrides: Partial<UserPoolClientType> = {}): UserPoolClientType {
  return {
    UserPoolId: POOL_ID,
    ClientId: CLIENT_ID,
    ClientName: 'lc-cog-apps-web',
    ClientSecret: 'secret',
    CreationDate: CREATED,
    LastModifiedDate: CREATED,
    RefreshTokenValidity: 30,
    TokenValidityUnits: {},
    ExplicitAuthFlows: ['ALLOW_USER_SRP_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
    SupportedIdentityProviders: ['COGNITO'],
    CallbackURLs: ['https://example.com/callback'],
    AllowedOAuthFlows: ['code'],
    AllowedOAuthScopes: ['email', 'openid'],
    AllowedOAuthFlowsUserPoolClient: true,
    PreventUserExistenceErrors: 'LEGACY',
    EnableTokenRevocation: true,
    AuthSessionValidity: 3,
    ...overrides,
  };
}

beforeEach(() => {
  cognitoMock.reset();
});

describe('toAppClientDetail', () => {
  it('should fill in the console defaults for validities the client does not set', () => {
    const detail = toAppClientDetail(
      createSdkClient({ RefreshTokenValidity: undefined, AuthSessionValidity: undefined }),
    );

    expect(detail.tokenValidity).toEqual({
      refreshToken: { value: 30, unit: 'days' },
      accessToken: { value: 60, unit: 'minutes' },
      idToken: { value: 60, unit: 'minutes' },
    });
    expect(detail.authSessionValidityMinutes).toBe(3);
  });

  it('should read a validity without units in the units AWS applies to it', () => {
    const detail = toAppClientDetail(
      createSdkClient({ AccessTokenValidity: 2, IdTokenValidity: 90, RefreshTokenValidity: 5 }),
    );

    expect(detail.tokenValidity.accessToken).toEqual({ value: 2, unit: 'hours' });
    expect(detail.tokenValidity.refreshToken).toEqual({ value: 5, unit: 'days' });
  });

  it('should hide OAuth flows and scopes while OAuth is switched off', () => {
    const detail = toAppClientDetail(createSdkClient({ AllowedOAuthFlowsUserPoolClient: false }));

    expect(detail.allowedOAuthFlows).toEqual([]);
    expect(detail.allowedOAuthScopes).toEqual([]);
  });

  it('should answer null for a public client secret', () => {
    expect(toAppClientDetail(createSdkClient({ ClientSecret: undefined })).clientSecret).toBeNull();
  });
});

describe('toClientChanges', () => {
  it('should send the three validities with their units together', () => {
    const changes = toClientChanges({
      tokenValidity: {
        refreshToken: { value: 7, unit: 'days' },
        accessToken: { value: 30, unit: 'minutes' },
        idToken: { value: 1, unit: 'hours' },
      },
    });

    expect(changes).toEqual({
      RefreshTokenValidity: 7,
      AccessTokenValidity: 30,
      IdTokenValidity: 1,
      TokenValidityUnits: { RefreshToken: 'days', AccessToken: 'minutes', IdToken: 'hours' },
    });
  });

  it('should switch OAuth off and clear the scopes for an empty flow list', () => {
    const changes = toClientChanges({ allowedOAuthFlows: [], allowedOAuthScopes: ['openid'] });

    expect(changes).toEqual({
      AllowedOAuthFlowsUserPoolClient: false,
      AllowedOAuthFlows: [],
      AllowedOAuthScopes: [],
    });
  });

  it('should leave out every setting that is not given', () => {
    expect(toClientChanges({ clientName: 'renamed' })).toEqual({ ClientName: 'renamed' });
  });

  it('should map prevent user existence errors to ENABLED or LEGACY', () => {
    expect(toClientChanges({ preventUserExistenceErrors: true })).toEqual({
      PreventUserExistenceErrors: 'ENABLED',
    });
    expect(toClientChanges({ preventUserExistenceErrors: false })).toEqual({
      PreventUserExistenceErrors: 'LEGACY',
    });
  });
});

describe('listAppClients', () => {
  it('should follow every page', async () => {
    cognitoMock
      .on(ListUserPoolClientsCommand)
      .resolvesOnce({
        UserPoolClients: [{ ClientId: 'a', ClientName: 'first' }],
        NextToken: 'next',
      })
      .resolvesOnce({ UserPoolClients: [{ ClientId: 'b', ClientName: 'second' }] });

    const appClients = await listAppClients(client, POOL_ID);

    expect(appClients).toEqual([
      { clientId: 'a', clientName: 'first' },
      { clientId: 'b', clientName: 'second' },
    ]);
  });
});

describe('createAppClient', () => {
  it('should create the client with OAuth on when it has flows', async () => {
    cognitoMock.on(CreateUserPoolClientCommand).resolves({ UserPoolClient: createSdkClient() });

    await createAppClient(client, POOL_ID, {
      clientName: 'lc-cog-apps-web',
      generateSecret: true,
      allowedOAuthFlows: ['code'],
      allowedOAuthScopes: ['openid'],
      callbackUrls: ['https://example.com/callback'],
    });

    expect(cognitoMock.commandCalls(CreateUserPoolClientCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      ClientName: 'lc-cog-apps-web',
      GenerateSecret: true,
      AllowedOAuthFlowsUserPoolClient: true,
      AllowedOAuthFlows: ['code'],
      AllowedOAuthScopes: ['openid'],
      CallbackURLs: ['https://example.com/callback'],
    });
  });
});

describe('updateAppClient', () => {
  it('should send the current settings back with only the changed ones replaced', async () => {
    cognitoMock.on(DescribeUserPoolClientCommand).resolves({ UserPoolClient: createSdkClient() });
    cognitoMock
      .on(UpdateUserPoolClientCommand)
      .resolves({ UserPoolClient: createSdkClient({ ClientName: 'renamed' }) });

    const updated = await updateAppClient(client, POOL_ID, CLIENT_ID, { clientName: 'renamed' });

    const input = cognitoMock.commandCalls(UpdateUserPoolClientCommand)[0]?.args[0].input;
    expect(input).toMatchObject({
      ClientName: 'renamed',
      CallbackURLs: ['https://example.com/callback'],
      AllowedOAuthFlows: ['code'],
      ExplicitAuthFlows: ['ALLOW_USER_SRP_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
    });
    expect(updated.clientName).toBe('renamed');
  });
});
