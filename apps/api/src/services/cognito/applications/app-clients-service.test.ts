import {
  CognitoIdentityProviderClient,
  CreateUserPoolClientCommand,
  DescribeUserPoolClientCommand,
  DescribeUserPoolCommand,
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

  it('should say whether the client has a secret and never give it', () => {
    const detail = toAppClientDetail(createSdkClient({ ClientSecret: 'client-secret-value' }));
    const publicClient = toAppClientDetail(createSdkClient({ ClientSecret: undefined }));

    expect(detail.hasClientSecret).toBe(true);
    expect(JSON.stringify(detail)).not.toContain('client-secret-value');
    expect(publicClient.hasClientSecret).toBe(false);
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

  describe('with a client that was changed elsewhere', () => {
    function sentInput() {
      return cognitoMock.commandCalls(UpdateUserPoolClientCommand)[0]?.args[0].input;
    }

    beforeEach(() => {
      cognitoMock.on(UpdateUserPoolClientCommand).resolves({ UserPoolClient: createSdkClient() });
    });

    it('should keep what the forms do not show', async () => {
      const analytics = { ApplicationId: 'app', RoleArn: 'arn:role', UserDataShared: true };
      cognitoMock.on(DescribeUserPoolClientCommand).resolves({
        UserPoolClient: createSdkClient({
          ReadAttributes: ['email'],
          WriteAttributes: ['name'],
          AnalyticsConfiguration: analytics,
          RefreshTokenRotation: { Feature: 'ENABLED', RetryGracePeriodSeconds: 10 },
        }),
      });

      await updateAppClient(client, POOL_ID, CLIENT_ID, { authSessionValidityMinutes: 5 });

      expect(sentInput()).toMatchObject({
        ReadAttributes: ['email'],
        WriteAttributes: ['name'],
        AnalyticsConfiguration: analytics,
        RefreshTokenRotation: { Feature: 'ENABLED', RetryGracePeriodSeconds: 10 },
      });
    });

    it('should change one token validity and keep the others with their units', async () => {
      cognitoMock.on(DescribeUserPoolClientCommand).resolves({
        UserPoolClient: createSdkClient({
          RefreshTokenValidity: 12,
          AccessTokenValidity: 20,
          IdTokenValidity: 2,
          TokenValidityUnits: { RefreshToken: 'hours', AccessToken: 'minutes', IdToken: 'hours' },
        }),
      });

      await updateAppClient(client, POOL_ID, CLIENT_ID, {
        tokenValidity: { accessToken: { value: 1, unit: 'hours' } },
      });

      expect(sentInput()).toMatchObject({
        RefreshTokenValidity: 12,
        AccessTokenValidity: 1,
        IdTokenValidity: 2,
        TokenValidityUnits: { RefreshToken: 'hours', AccessToken: 'hours', IdToken: 'hours' },
      });
    });

    it('should keep list entries that were added or removed since the form was opened', async () => {
      cognitoMock.on(DescribeUserPoolClientCommand).resolves({
        UserPoolClient: createSdkClient({
          CallbackURLs: ['https://a.example.com', 'https://elsewhere.example.com'],
          SupportedIdentityProviders: ['COGNITO', 'Google'],
        }),
      });

      await updateAppClient(
        client,
        POOL_ID,
        CLIENT_ID,
        { callbackUrls: ['https://a.example.com', 'https://b.example.com'] },
        { callbackUrls: ['https://a.example.com'] },
      );

      expect(sentInput()).toMatchObject({
        CallbackURLs: [
          'https://a.example.com',
          'https://elsewhere.example.com',
          'https://b.example.com',
        ],
        SupportedIdentityProviders: ['COGNITO', 'Google'],
        AllowedOAuthFlows: ['code'],
        AllowedOAuthScopes: ['email', 'openid'],
      });
    });

    it('should start from every attribute when the client has no list yet', async () => {
      cognitoMock.on(DescribeUserPoolClientCommand).resolves({
        UserPoolClient: createSdkClient(),
      });
      cognitoMock.on(DescribeUserPoolCommand).resolves({
        UserPool: {
          SchemaAttributes: [
            { Name: 'sub' },
            { Name: 'email' },
            { Name: 'email_verified' },
            { Name: 'name' },
            { Name: 'custom:added-elsewhere' },
            { Name: 'custom:fixed', Mutable: false },
            { Name: 'dev:internal', DeveloperOnlyAttribute: true },
            { Name: 'identities' },
          ],
        },
      });

      await updateAppClient(
        client,
        POOL_ID,
        CLIENT_ID,
        { readAttributes: ['name'], writeAttributes: ['name'] },
        { readAttributes: ['email', 'name'], writeAttributes: ['email', 'name'] },
      );

      expect(sentInput()).toMatchObject({
        ReadAttributes: ['email_verified', 'name', 'custom:added-elsewhere', 'custom:fixed'],
        WriteAttributes: ['name', 'custom:added-elsewhere'],
      });
    });

    it('should refuse a save that leaves no attribute, which Cognito reads as all', async () => {
      cognitoMock.on(DescribeUserPoolClientCommand).resolves({
        UserPoolClient: createSdkClient({ WriteAttributes: ['email'] }),
      });
      cognitoMock.on(DescribeUserPoolCommand).resolves({ UserPool: {} });

      const save = updateAppClient(
        client,
        POOL_ID,
        CLIENT_ID,
        { writeAttributes: ['name'] },
        { writeAttributes: ['email', 'name'] },
      );

      await expect(save).rejects.toThrow(/changed since you opened this page/);
      expect(sentInput()).toBeUndefined();
    });

    it.each([
      ['another scope', { allowedOAuthFlows: ['code'], allowedOAuthScopes: ['openid'] }],
      ['another grant type', { allowedOAuthFlows: [], allowedOAuthScopes: ['openid', 'email'] }],
    ])('should refuse a grant type of a form that was opened with %s', async (_case, loaded) => {
      cognitoMock.on(DescribeUserPoolClientCommand).resolves({ UserPoolClient: createSdkClient() });

      const save = updateAppClient(
        client,
        POOL_ID,
        CLIENT_ID,
        { allowedOAuthFlows: ['implicit'] },
        loaded,
      );

      await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
      expect(sentInput()).toBeUndefined();
    });

    it('should refuse a token duration whose unit changed since the form was opened', async () => {
      cognitoMock.on(DescribeUserPoolClientCommand).resolves({
        UserPoolClient: createSdkClient({
          AccessTokenValidity: 20,
          IdTokenValidity: 2,
          TokenValidityUnits: { AccessToken: 'hours', IdToken: 'hours' },
        }),
      });
      const loaded = {
        accessToken: { value: 20, unit: 'minutes' },
        idToken: { value: 2, unit: 'hours' },
      } as const;
      const save = (token: 'accessToken' | 'idToken') =>
        updateAppClient(
          client,
          POOL_ID,
          CLIENT_ID,
          { tokenValidity: { [token]: { value: 30, unit: 'minutes' } } },
          { tokenValidity: { [token]: loaded[token] } },
        );

      await expect(save('accessToken')).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
      expect(sentInput()).toBeUndefined();
      await save('idToken');
      expect(sentInput()).toMatchObject({ AccessTokenValidity: 20, IdTokenValidity: 30 });
    });

    it('should keep the scopes when only the flows change', async () => {
      cognitoMock.on(DescribeUserPoolClientCommand).resolves({ UserPoolClient: createSdkClient() });

      await updateAppClient(
        client,
        POOL_ID,
        CLIENT_ID,
        { allowedOAuthFlows: ['code', 'implicit'] },
        { allowedOAuthFlows: ['code'] },
      );

      expect(sentInput()).toMatchObject({
        AllowedOAuthFlowsUserPoolClient: true,
        AllowedOAuthFlows: ['code', 'implicit'],
        AllowedOAuthScopes: ['email', 'openid'],
      });
    });

    it('should drop the default redirect URI only when its callback URL goes', async () => {
      cognitoMock.on(DescribeUserPoolClientCommand).resolves({
        UserPoolClient: createSdkClient({ DefaultRedirectURI: 'https://example.com/callback' }),
      });

      await updateAppClient(client, POOL_ID, CLIENT_ID, { clientName: 'renamed' });
      await updateAppClient(client, POOL_ID, CLIENT_ID, {
        callbackUrls: ['https://b.example.com'],
      });

      const inputs = cognitoMock
        .commandCalls(UpdateUserPoolClientCommand)
        .map((call) => call.args[0].input.DefaultRedirectURI);
      expect(inputs).toEqual(['https://example.com/callback', undefined]);
    });

    it('should keep the flows of an older client', async () => {
      cognitoMock.on(DescribeUserPoolClientCommand).resolves({
        UserPoolClient: createSdkClient({ ExplicitAuthFlows: ['ADMIN_NO_SRP_AUTH'] }),
      });

      await updateAppClient(client, POOL_ID, CLIENT_ID, { clientName: 'renamed' });

      expect(sentInput()).toMatchObject({ ExplicitAuthFlows: ['ADMIN_NO_SRP_AUTH'] });
    });
  });
});
