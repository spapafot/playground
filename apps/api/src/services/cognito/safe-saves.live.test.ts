import {
  AddCustomAttributesCommand,
  CognitoIdentityProviderClient,
  CreateGroupCommand,
  CreateIdentityProviderCommand,
  CreateResourceServerCommand,
  CreateUserPoolClientCommand,
  type CreateUserPoolClientCommandInput,
  CreateUserPoolCommand,
  CreateUserPoolDomainCommand,
  DeleteUserPoolCommand,
  DeleteUserPoolDomainCommand,
  DescribeIdentityProviderCommand,
  DescribeResourceServerCommand,
  DescribeUserPoolClientCommand,
  DescribeUserPoolCommand,
  GetGroupCommand,
  GetUICustomizationCommand,
  GetUserPoolMfaConfigCommand,
  type GetUserPoolMfaConfigResponse,
  SetUICustomizationCommand,
  SetUserPoolMfaConfigCommand,
  TagResourceCommand,
  UpdateGroupCommand,
  UpdateIdentityProviderCommand,
  UpdateResourceServerCommand,
  type UserPoolClientType,
  type UserPoolType,
} from '@aws-sdk/client-cognito-identity-provider';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import { createLiveLambdaHelpers, LAMBDA_LIVE_TEST_TIMEOUT_MS } from '../../test/live-lambda.js';
import { createSesIdentity, deleteSesIdentity } from './live-ses-identity.js';

const PREFIX = 'lc-cog-safe';
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:lc-cog-safe';
const LOGO = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

function emulatorClient(): CognitoIdentityProviderClient {
  const config = loadConfig();
  const session = new EmulatorConnection(config).getSession();
  return new CognitoIdentityProviderClient({
    endpoint: config.emulatorEndpoint,
    region: config.region,
    credentials: session.credentials,
    requestHandler: new NodeHttpHandler({ httpsAgent: session.httpsAgent }),
  });
}

/**
 * Each resource is made with the SDK and holds settings that the forms do not show. A save of one
 * setting through the route must change only that setting.
 */
describeLive('Cognito saves that change only what the user changed (live)', () => {
  const app = liveApp();
  let client: CognitoIdentityProviderClient;
  const poolIds: string[] = [];
  // Email MFA, which the pool has, needs a sender of Amazon SES
  const senderAddress = `${uniqueName(PREFIX)}@example.com`;
  let senderArn = '';

  async function save(method: string, path: string, body: unknown, status = 204): Promise<void> {
    const response = await app.request(`/api/cognito/user-pools/${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    expect({ status: response.status, text: response.ok ? '' : await response.text() }).toEqual({
      status,
      text: '',
    });
  }

  async function createPool(): Promise<string> {
    const { UserPool } = await client.send(
      new CreateUserPoolCommand({
        PoolName: uniqueName(PREFIX),
        UsernameAttributes: ['email'],
        AutoVerifiedAttributes: ['email'],
        UserAttributeUpdateSettings: { AttributesRequireVerificationBeforeUpdate: ['email'] },
        Policies: {
          PasswordPolicy: {
            MinimumLength: 12,
            RequireNumbers: true,
            PasswordHistorySize: 5,
            TemporaryPasswordValidityDays: 3,
          },
          SignInPolicy: { AllowedFirstAuthFactors: ['PASSWORD', 'EMAIL_OTP'] },
        },
        DeviceConfiguration: {
          ChallengeRequiredOnNewDevice: true,
          DeviceOnlyRememberedOnUserPrompt: true,
        },
        EmailConfiguration: {
          EmailSendingAccount: 'DEVELOPER',
          SourceArn: senderArn,
          From: senderAddress,
          ReplyToEmailAddress: 'reply@example.com',
        },
        LambdaConfig: { PreSignUp: FUNCTION_ARN },
        AccountRecoverySetting: { RecoveryMechanisms: [{ Name: 'admin_only', Priority: 1 }] },
        AdminCreateUserConfig: {
          AllowAdminCreateUserOnly: true,
          InviteMessageTemplate: { EmailSubject: 'Hello', EmailMessage: 'I am {username} {####}' },
        },
        VerificationMessageTemplate: {
          DefaultEmailOption: 'CONFIRM_WITH_LINK',
          EmailSubject: 'Code',
          EmailMessage: 'Code {####}',
          EmailSubjectByLink: 'Link',
          EmailMessageByLink: 'Open {##this##}',
        },
        UserPoolTags: { team: 'web' },
      }),
    );
    const poolId = UserPool?.Id ?? '';
    poolIds.push(poolId);
    await client.send(
      new SetUserPoolMfaConfigCommand({
        UserPoolId: poolId,
        MfaConfiguration: 'OPTIONAL',
        SoftwareTokenMfaConfiguration: { Enabled: true },
        EmailMfaConfiguration: { Subject: 'Your code', Message: 'Code {####}' },
        WebAuthnConfiguration: {
          RelyingPartyId: 'example.com',
          UserVerification: 'required',
          FactorConfiguration: 'MULTI_FACTOR_WITH_USER_VERIFICATION',
        },
      }),
    );
    return poolId;
  }

  async function readPool(poolId: string): Promise<UserPoolType> {
    const { UserPool } = await client.send(new DescribeUserPoolCommand({ UserPoolId: poolId }));
    return { ...UserPool, LastModifiedDate: undefined };
  }

  async function readMfa(poolId: string): Promise<GetUserPoolMfaConfigResponse> {
    const output = await client.send(new GetUserPoolMfaConfigCommand({ UserPoolId: poolId }));
    return { ...output, $metadata: undefined } as GetUserPoolMfaConfigResponse;
  }

  beforeAll(async () => {
    client = emulatorClient();
    senderArn = await createSesIdentity(senderAddress);
  });

  afterAll(async () => {
    for (const poolId of poolIds) {
      const { UserPool } = await client.send(new DescribeUserPoolCommand({ UserPoolId: poolId }));
      if (UserPool?.Domain) {
        await client.send(
          new DeleteUserPoolDomainCommand({ UserPoolId: poolId, Domain: UserPool.Domain }),
        );
      }
      await client.send(new DeleteUserPoolCommand({ UserPoolId: poolId }));
    }
    await deleteSesIdentity(senderAddress);
  });

  describe('of a user pool', () => {
    interface PoolSave {
      name: string;
      path: string;
      body: unknown;
      pool?: (before: UserPoolType) => Partial<UserPoolType>;
      mfa?: (before: GetUserPoolMfaConfigResponse) => Partial<GetUserPoolMfaConfigResponse>;
    }

    it.each<PoolSave>([
      {
        name: 'the minimum password length',
        path: 'password-policy',
        body: { minimumLength: 14 },
        pool: ({ Policies }) => ({
          Policies: {
            ...Policies,
            PasswordPolicy: { ...Policies?.PasswordPolicy, MinimumLength: 14 },
          },
        }),
      },
      {
        name: 'a first authentication factor',
        path: 'sign-in-factors',
        body: {
          allowedFirstAuthFactors: ['PASSWORD', 'WEB_AUTHN'],
          loaded: ['PASSWORD'],
        },
        pool: ({ Policies }) => ({
          Policies: {
            ...Policies,
            SignInPolicy: { AllowedFirstAuthFactors: ['PASSWORD', 'EMAIL_OTP', 'WEB_AUTHN'] },
          },
        }),
      },
      {
        name: 'the reply-to address of the email configuration',
        path: 'email-configuration',
        body: { replyToEmailAddress: 'other@example.com' },
        pool: ({ EmailConfiguration }) => ({
          EmailConfiguration: { ...EmailConfiguration, ReplyToEmailAddress: 'other@example.com' },
        }),
      },
      {
        name: 'the device tracking mode',
        path: 'device-tracking',
        body: { mode: 'always' },
        pool: ({ DeviceConfiguration }) => ({
          DeviceConfiguration: { ...DeviceConfiguration, DeviceOnlyRememberedOnUserPrompt: false },
        }),
      },
      {
        name: 'self-registration',
        path: 'self-registration',
        body: { enabled: true },
        pool: ({ AdminCreateUserConfig }) => ({
          AdminCreateUserConfig: { ...AdminCreateUserConfig, AllowAdminCreateUserOnly: false },
        }),
      },
      {
        name: 'the subject of the verification message',
        path: 'message-templates/verification',
        body: { emailSubject: 'Another subject' },
        pool: ({ VerificationMessageTemplate }) => ({
          EmailVerificationSubject: 'Another subject',
          VerificationMessageTemplate: {
            ...VerificationMessageTemplate,
            EmailSubject: 'Another subject',
          },
        }),
      },
      {
        name: 'the relying party of the passkeys',
        path: 'passkey',
        body: { relyingPartyId: 'login.example.com' },
        mfa: ({ WebAuthnConfiguration }) => ({
          WebAuthnConfiguration: { ...WebAuthnConfiguration, RelyingPartyId: 'login.example.com' },
        }),
      },
      {
        name: 'the authenticator apps of MFA',
        path: 'mfa',
        body: { authenticatorApps: false },
        mfa: () => ({ SoftwareTokenMfaConfiguration: { Enabled: false } }),
      },
    ])('should change only $name', async ({ path, body, pool, mfa }) => {
      // Arrange
      const poolId = await createPool();
      const before = await readPool(poolId);
      const mfaBefore = await readMfa(poolId);

      // Act
      await save('PUT', `${poolId}/${path}`, body);

      // Assert
      expect(await readPool(poolId)).toEqual({ ...before, ...pool?.(before) });
      expect(await readMfa(poolId)).toEqual({ ...mfaBefore, ...mfa?.(mfaBefore) });
    });

    it('should keep MFA and the plan when a change to a plan without email MFA fails', async () => {
      // Arrange
      const poolId = await createPool();
      const before = await readPool(poolId);
      const mfaBefore = await readMfa(poolId);

      // Act: updateUserPool sets MFA again after the update, which Lite refuses for email MFA
      const { updateUserPool } = await import('./user-pool-update.js');
      await expect(updateUserPool(client, poolId, { UserPoolTier: 'LITE' })).rejects.toThrow();

      // Assert
      expect(await readPool(poolId)).toEqual(before);
      expect(await readMfa(poolId)).toEqual(mfaBefore);
    });

    it('should save the tags that the user changed and keep the others', async () => {
      // Arrange
      const poolId = await createPool();
      const { Arn } = await readPool(poolId);
      await client.send(new TagResourceCommand({ ResourceArn: Arn, Tags: { elsewhere: 'yes' } }));

      // Act
      await save('PUT', `${poolId}/tags`, { tags: { stage: 'dev' }, loaded: { team: 'web' } });

      // Assert
      expect((await readPool(poolId)).UserPoolTags).toEqual({ elsewhere: 'yes', stage: 'dev' });
    });

    describe('with Lambda functions', () => {
      const lambda = createLiveLambdaHelpers(app);
      const functionNames = [uniqueName('lc-cog-safe-fn'), uniqueName('lc-cog-safe-fn2')];
      let functionArn = '';
      let otherArn = '';

      beforeAll(async () => {
        const [name = '', otherName = ''] = functionNames;
        functionArn = await lambda.createLoggingFunction(name);
        otherArn = await lambda.createLoggingFunction(otherName);
      }, LAMBDA_LIVE_TEST_TIMEOUT_MS);

      afterAll(async () => {
        for (const name of functionNames) await lambda.deleteLoggingFunction(name);
      });

      it('should refuse a new event version for a token function replaced elsewhere', async () => {
        // Arrange
        const poolId = await createPool();
        const path = `${poolId}/lambda-triggers/PreTokenGeneration`;
        await save('PUT', path, { lambdaArn: functionArn, lambdaVersion: 'V1_0', loaded: [] });
        const rowOf = (lambdaArn: string) => [
          { trigger: 'PreTokenGenerationConfig', lambdaArn, lambdaVersion: 'V1_0' },
        ];
        await save('PUT', path, { lambdaArn: otherArn, lambdaVersion: 'V1_0' });

        // Act
        const outdated = await app.request(`/api/cognito/user-pools/${path}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lambdaArn: functionArn,
            lambdaVersion: 'V2_0',
            loaded: rowOf(functionArn),
          }),
        });

        // Assert
        expect(outdated.status).toBe(409);
        expect((await readPool(poolId)).LambdaConfig).toMatchObject({
          PreSignUp: FUNCTION_ARN,
          PreTokenGenerationConfig: { LambdaArn: otherArn, LambdaVersion: 'V1_0' },
        });
        await save('PUT', path, {
          lambdaArn: functionArn,
          lambdaVersion: 'V2_0',
          loaded: rowOf(otherArn),
        });
      });
    });

    it('should refuse attributes to verify from an older state', async () => {
      // Arrange: the form was opened when the pool verified nothing
      const poolId = await createPool();
      const before = await readPool(poolId);

      // Act
      const refused = await app.request(
        `/api/cognito/user-pools/${poolId}/attribute-verification`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            attributesToVerify: ['phone_number'],
            loaded: { attributesToVerify: [], attributesRequireVerificationBeforeUpdate: [] },
          }),
        },
      );

      // Assert
      expect(refused.status).toBe(409);
      expect(await readPool(poolId)).toEqual(before);
    });

    it('should refuse hosted UI CSS from an older state and keep the logo', async () => {
      // Arrange
      const poolId = await createPool();
      await client.send(
        new CreateUserPoolDomainCommand({ UserPoolId: poolId, Domain: uniqueName(PREFIX) }),
      );
      const css = '.banner-customizable { background-color: red; }';
      const read = async () =>
        (await client.send(new GetUICustomizationCommand({ UserPoolId: poolId }))).UICustomization;
      await client.send(
        new SetUICustomizationCommand({ UserPoolId: poolId, CSS: css, ImageFile: LOGO }),
      );
      const before = await read();
      const newCss = '.banner-customizable { background-color: blue; }';

      // Act and Assert
      const refused = await app.request(
        `/api/cognito/user-pools/${poolId}/managed-login/ui-customization`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ css: newCss, loaded: '' }),
        },
      );
      expect(refused.status).toBe(409);
      expect((await read())?.CSS).toBe(css);

      await save(
        'PUT',
        `${poolId}/managed-login/ui-customization`,
        { css: newCss, loaded: css },
        200,
      );
      expect(await read()).toMatchObject({ CSS: newCss, ImageUrl: before?.ImageUrl });
      expect(before?.ImageUrl).toEqual(expect.any(String));
    });
  });

  describe('of an app client', () => {
    let poolId = '';

    async function createClient(
      input: Partial<CreateUserPoolClientCommandInput>,
    ): Promise<{ path: string; read: () => Promise<UserPoolClientType> }> {
      const { UserPoolClient } = await client.send(
        new CreateUserPoolClientCommand({
          UserPoolId: poolId,
          ClientName: uniqueName(PREFIX),
          CallbackURLs: ['https://a.example.com', 'https://elsewhere.example.com'],
          DefaultRedirectURI: 'https://a.example.com',
          LogoutURLs: ['https://a.example.com/logout'],
          AllowedOAuthFlowsUserPoolClient: true,
          AllowedOAuthFlows: ['code'],
          AllowedOAuthScopes: ['openid', 'email'],
          SupportedIdentityProviders: ['COGNITO'],
          ReadAttributes: ['email', 'name'],
          WriteAttributes: ['email'],
          RefreshTokenValidity: 12,
          AccessTokenValidity: 20,
          IdTokenValidity: 25,
          TokenValidityUnits: { RefreshToken: 'hours', AccessToken: 'minutes', IdToken: 'minutes' },
          ...input,
        }),
      );
      const ClientId = UserPoolClient?.ClientId ?? '';
      return {
        path: `${poolId}/app-clients/${ClientId}`,
        read: async () => {
          const output = await client.send(
            new DescribeUserPoolClientCommand({ UserPoolId: poolId, ClientId }),
          );
          return { ...output.UserPoolClient, LastModifiedDate: undefined };
        },
      };
    }

    async function patch(path: string, body: unknown): Promise<Response> {
      return app.request(`/api/cognito/user-pools/${path}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    }

    beforeAll(async () => {
      poolId = await createPool();
    });

    it('should change one token validity of a client with older flows', async () => {
      // Arrange
      const { path, read } = await createClient({
        ExplicitAuthFlows: ['ADMIN_NO_SRP_AUTH', 'USER_PASSWORD_AUTH'],
        AnalyticsConfiguration: {
          ApplicationArn: 'arn:aws:mobiletargeting:us-east-1:000000000000:apps/lc-cog-safe',
          UserDataShared: false,
        },
      });
      const before = await read();

      // Act
      await save(
        'PATCH',
        path,
        { tokenValidity: { accessToken: { value: 40, unit: 'minutes' } } },
        200,
      );

      // Assert
      expect(await read()).toEqual({ ...before, AccessTokenValidity: 40 });
      expect(before.ExplicitAuthFlows).toHaveLength(2);
      expect(before.AnalyticsConfiguration).toBeDefined();
    });

    it('should take one attribute away from a client that had access to all', async () => {
      // Arrange
      const { path, read } = await createClient({
        ExplicitAuthFlows: ['ALLOW_REFRESH_TOKEN_AUTH'],
        ReadAttributes: undefined,
      });
      const before = await read();
      const { UserPool } = await client.send(new DescribeUserPoolCommand({ UserPoolId: poolId }));
      // No app client can be given access to the links of a federated user
      const all = (UserPool?.SchemaAttributes ?? []).flatMap(({ Name }) =>
        Name && Name !== 'sub' && Name !== 'identities' ? [Name] : [],
      );

      // Act
      await save(
        'PATCH',
        path,
        {
          readAttributes: all.filter((name) => name !== 'birthdate'),
          loaded: { readAttributes: all },
        },
        200,
      );

      // Assert
      const { ReadAttributes = [], ...after } = await read();
      expect(before.ReadAttributes).toBeUndefined();
      expect([...ReadAttributes].sort()).toEqual(all.filter((name) => name !== 'birthdate').sort());
      expect(after).toEqual({ ...before, ReadAttributes: undefined });
    });

    it('should keep a fixed attribute read-only when a write permission goes', async () => {
      // Arrange
      await client.send(
        new AddCustomAttributesCommand({
          UserPoolId: poolId,
          CustomAttributes: [
            { Name: 'fixed', AttributeDataType: 'String', Mutable: false },
            { Name: 'team', AttributeDataType: 'String', Mutable: true },
          ],
        }),
      );
      const { path, read } = await createClient({
        ExplicitAuthFlows: ['ALLOW_REFRESH_TOKEN_AUTH'],
        ReadAttributes: undefined,
        WriteAttributes: undefined,
      });
      const before = await read();

      // Act
      await save(
        'PATCH',
        path,
        {
          writeAttributes: ['email', 'custom:team'],
          loaded: { writeAttributes: ['email', 'name', 'custom:team'] },
        },
        200,
      );

      // Assert
      const { WriteAttributes = [], ...after } = await read();
      expect(before.WriteAttributes).toBeUndefined();
      expect(WriteAttributes).toEqual(expect.arrayContaining(['email', 'nickname', 'custom:team']));
      expect(WriteAttributes).not.toContain('name');
      expect(WriteAttributes).not.toContain('custom:fixed');
      expect(after).toEqual({ ...before, WriteAttributes: undefined });
    });

    it('should refuse a scope and a token duration from an older state', async () => {
      // Arrange: OAuth went off, and the access tokens went from 20 hours to 20 minutes
      const { path, read } = await createClient({
        ExplicitAuthFlows: ['ALLOW_REFRESH_TOKEN_AUTH'],
        AllowedOAuthFlowsUserPoolClient: false,
        AllowedOAuthFlows: undefined,
        AllowedOAuthScopes: undefined,
      });
      const before = await read();
      const outdated = [
        {
          allowedOAuthScopes: ['openid', 'email', 'phone'],
          loaded: { allowedOAuthFlows: ['code'], allowedOAuthScopes: ['openid', 'email'] },
        },
        {
          tokenValidity: { accessToken: { value: 30, unit: 'minutes' } },
          loaded: { tokenValidity: { accessToken: { value: 20, unit: 'hours' } } },
        },
      ];

      // Act
      const statuses = await Promise.all(
        outdated.map(async (body) => (await patch(path, body)).status),
      );

      // Assert
      expect(statuses).toEqual([409, 409]);
      expect(await read()).toEqual(before);
    });

    it('should add a callback URL next to one that was added elsewhere', async () => {
      // Arrange
      const { path, read } = await createClient({
        ExplicitAuthFlows: ['ALLOW_REFRESH_TOKEN_AUTH'],
        RefreshTokenRotation: { Feature: 'DISABLED' },
      });
      const before = await read();

      // Act
      await save(
        'PATCH',
        path,
        {
          callbackUrls: ['https://a.example.com', 'https://b.example.com'],
          loaded: { callbackUrls: ['https://a.example.com'] },
        },
        200,
      );

      // Assert
      const { CallbackURLs = [], ...after } = await read();
      expect([...CallbackURLs].sort()).toEqual([
        'https://a.example.com',
        'https://b.example.com',
        'https://elsewhere.example.com',
      ]);
      expect(after).toEqual({ ...before, CallbackURLs: undefined });
    });
  });

  describe('of the other resources', () => {
    let poolId = '';

    beforeAll(async () => {
      poolId = await createPool();
    });

    it('should keep the scopes of a resource server that were added elsewhere', async () => {
      // Arrange
      const Identifier = 'lc-cog-safe-api';
      const scopes = ['read', 'write'].map((name) => ({ ScopeName: name, ScopeDescription: name }));
      await client.send(
        new CreateResourceServerCommand({
          UserPoolId: poolId,
          Identifier,
          Name: 'api',
          Scopes: scopes.slice(0, 1),
        }),
      );
      await client.send(
        new UpdateResourceServerCommand({
          UserPoolId: poolId,
          Identifier,
          Name: 'renamed elsewhere',
          Scopes: scopes,
        }),
      );

      // Act
      const read = { scopeName: 'read', scopeDescription: 'read' };
      await save(
        'PUT',
        `${poolId}/resource-servers/${Identifier}`,
        { scopes: [{ ...read, scopeDescription: 'Read all' }], loadedScopes: [read] },
        200,
      );

      // Assert
      const { ResourceServer } = await client.send(
        new DescribeResourceServerCommand({ UserPoolId: poolId, Identifier }),
      );
      expect(ResourceServer?.Name).toBe('renamed elsewhere');
      expect(ResourceServer?.Scopes).toEqual([
        { ScopeName: 'read', ScopeDescription: 'Read all' },
        { ScopeName: 'write', ScopeDescription: 'write' },
      ]);
    });

    it('should keep the description of a group when its precedence changes', async () => {
      // Arrange
      const GroupName = 'lc-cog-safe-group';
      await client.send(
        new CreateGroupCommand({
          UserPoolId: poolId,
          GroupName,
          Description: 'Old',
          RoleArn: 'arn:aws:iam::000000000000:role/lc-cog-safe',
          Precedence: 3,
        }),
      );
      await client.send(
        new UpdateGroupCommand({ UserPoolId: poolId, GroupName, Description: 'Elsewhere' }),
      );

      // Act
      await save('PUT', `${poolId}/groups/${GroupName}`, { precedence: 1 }, 200);

      // Assert
      const { Group } = await client.send(new GetGroupCommand({ UserPoolId: poolId, GroupName }));
      expect(Group).toMatchObject({
        Description: 'Elsewhere',
        RoleArn: 'arn:aws:iam::000000000000:role/lc-cog-safe',
        Precedence: 1,
      });
    });

    it('should save an identity provider with its mapping as one unit', async () => {
      // Arrange
      const ProviderName = 'Google';
      const path = `${poolId}/identity-providers/${ProviderName}`;
      const details = { client_id: 'id', client_secret: 'secret', authorize_scopes: 'openid' };
      await client.send(
        new CreateIdentityProviderCommand({
          UserPoolId: poolId,
          ProviderName,
          ProviderType: 'Google',
          ProviderDetails: details,
          AttributeMapping: { email: 'email' },
          IdpIdentifiers: ['one'],
        }),
      );
      const open = async () => {
        const response = await app.request(`/api/cognito/user-pools/${path}`);
        const text = await response.text();
        expect(text).not.toMatch(/secret"?:|rotated/);
        const { identityProvider } = JSON.parse(text) as {
          identityProvider: Record<'providerDetails' | 'attributeMapping', Record<string, string>>;
        };
        const { providerDetails, attributeMapping } = identityProvider;
        return { providerDetails, attributeMapping };
      };
      const read = async () =>
        (
          await client.send(
            new DescribeIdentityProviderCommand({ UserPoolId: poolId, ProviderName }),
          )
        ).IdentityProvider;
      const opened = await open();
      const change = {
        providerType: 'Google',
        providerDetails: { authorize_scopes: 'openid email' },
        idpIdentifiers: ['one', 'two'],
      };

      // Act: somebody else rotates the secret and changes the mapping and the identifiers
      await client.send(
        new UpdateIdentityProviderCommand({
          UserPoolId: poolId,
          ProviderName,
          ProviderDetails: { ...details, client_secret: 'rotated' },
          AttributeMapping: { email: 'email', nickname: 'name' },
          IdpIdentifiers: ['one', 'elsewhere'],
        }),
      );
      const before = await read();
      const put = async (body: unknown) =>
        (
          await app.request(`/api/cognito/user-pools/${path}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
        ).status;
      const outdated = { ...change, loaded: { ...opened, idpIdentifiers: ['one'] } };
      expect(await put(outdated)).toBe(409);
      const loaded = { ...(await open()), idpIdentifiers: ['one'] };
      // The stored secret belongs to the stored client ID
      expect(await put({ ...change, providerDetails: { client_id: 'new-id' }, loaded })).toBe(400);
      expect(await read()).toEqual(before);
      await save('PUT', path, { ...change, loaded }, 200);

      // Assert
      expect(await read()).toEqual({
        ...before,
        LastModifiedDate: expect.any(Date) as Date,
        ProviderDetails: { ...before?.ProviderDetails, authorize_scopes: 'openid email' },
        IdpIdentifiers: ['one', 'elsewhere', 'two'],
      });
      expect(before?.ProviderDetails?.client_secret).toBe('rotated');
    });
  });
});
