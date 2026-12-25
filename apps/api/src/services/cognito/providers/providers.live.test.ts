import {
  AdminCreateUserCommand,
  CognitoIdentityProviderClient,
  CreateUserPoolCommand,
  DeleteUserPoolCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { CreateKeyCommand, KMSClient, ScheduleKeyDeletionCommand } from '@aws-sdk/client-kms';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createLiveLambdaHelpers, LAMBDA_LIVE_TEST_TIMEOUT_MS } from '../../../test/live-lambda.js';
import type { UserPoolDetail } from '../user-pool-mappers.js';
import type {
  IdentityProviderDetail,
  IdentityProviderSummary,
} from './identity-providers-service.js';

const PREFIX = 'lc-cog-prov';
const MINIMUM_PASSWORD_LENGTH = 12;
const SAML_METADATA =
  '<?xml version="1.0"?><md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" ' +
  'entityID="https://idp.example.com"><md:IDPSSODescriptor ' +
  'protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol"><md:SingleSignOnService ' +
  'Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" ' +
  'Location="https://idp.example.com/sso"/></md:IDPSSODescriptor></md:EntityDescriptor>';
const OIDC_DETAILS = {
  client_id: 'oid',
  client_secret: 'osecret',
  authorize_scopes: 'openid email',
  attributes_request_method: 'GET',
  oidc_issuer: 'https://issuer.example.com',
};
const OIDC_ENDPOINTS = {
  authorize_url: 'https://issuer.example.com/authorize',
  token_url: 'https://issuer.example.com/token',
  attributes_url: 'https://issuer.example.com/userinfo',
  jwks_uri: 'https://issuer.example.com/jwks',
};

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

describeLive('Cognito providers and Lambda triggers (live)', () => {
  const app = liveApp();
  let client: CognitoIdentityProviderClient;
  let poolId = '';
  let poolPath = '';
  const oidcName = `${PREFIX}-oidc`;
  const samlName = `${PREFIX}-saml`;
  const oidcAutoName = `${PREFIX}-oidc-auto`;

  async function send(method: string, path: string, body?: unknown) {
    const response = await app.request(`${poolPath}${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
  }

  async function createProvider(body: Record<string, unknown>): Promise<IdentityProviderDetail> {
    const response = await send('POST', '/identity-providers', {
      attributeMapping: {},
      idpIdentifiers: [],
      ...body,
    });
    expect(response.status).toBe(201);
    return (response.body as { identityProvider: IdentityProviderDetail }).identityProvider;
  }

  async function getProvider(name: string): Promise<IdentityProviderDetail> {
    const response = await send('GET', `/identity-providers/${encodeURIComponent(name)}`);
    expect(response.status).toBe(200);
    return (response.body as { identityProvider: IdentityProviderDetail }).identityProvider;
  }

  async function getPool(): Promise<UserPoolDetail> {
    const response = await send('GET', '');
    expect(response.status).toBe(200);
    return (response.body as { userPool: UserPoolDetail }).userPool;
  }

  beforeAll(async () => {
    client = emulatorClient();
    const created = await client.send(
      new CreateUserPoolCommand({
        PoolName: uniqueName(PREFIX),
        UsernameAttributes: ['email'],
        Policies: { PasswordPolicy: { MinimumLength: MINIMUM_PASSWORD_LENGTH } },
        UserPoolTags: { team: 'providers' },
      }),
    );
    poolId = created.UserPool?.Id ?? '';
    poolPath = `/api/cognito/user-pools/${poolId}`;
  });

  afterAll(async () => {
    // Deleting the pool deletes its providers and triggers with it
    if (poolId) await client.send(new DeleteUserPoolCommand({ UserPoolId: poolId }));
  });

  describe('identity providers', () => {
    it('should create Google with the default username mapping and its endpoints', async () => {
      const google = await createProvider({
        providerType: 'Google',
        providerName: 'Google',
        providerDetails: {
          client_id: 'gid',
          client_secret: 'gsecret',
          authorize_scopes: 'profile email openid',
        },
        attributeMapping: { email: 'email' },
      });

      expect(google.attributeMapping).toEqual({ username: 'sub', email: 'email' });
      expect(google.providerDetails.authorize_url).toMatch(/^https:\/\/accounts\.google\.com/);
    });

    it.each([
      ['Facebook', 'public_profile,email', 'id'],
      ['LoginWithAmazon', 'profile', 'user_id'],
    ])('should create %s', async (providerType, scopes, usernameAttribute) => {
      const provider = await createProvider({
        providerType,
        providerName: providerType,
        providerDetails: { client_id: 'cid', client_secret: 'secret', authorize_scopes: scopes },
      });

      expect(provider.providerType).toBe(providerType);
      expect(provider.attributeMapping.username).toBe(usernameAttribute);
    });

    it('should create Sign in with Apple with its private key', async () => {
      const apple = await createProvider({
        providerType: 'SignInWithApple',
        providerName: 'SignInWithApple',
        providerDetails: {
          client_id: 'com.example.web',
          team_id: 'TEAMID1234',
          key_id: 'KEYID12345',
          private_key: '-----BEGIN PRIVATE KEY-----\nMIGT\n-----END PRIVATE KEY-----',
          authorize_scopes: 'email name',
        },
      });

      expect(apple.providerDetails).toMatchObject({ team_id: 'TEAMID1234', key_id: 'KEYID12345' });
      expect(apple.providerDetails).not.toHaveProperty('private_key');
      expect(apple.storedSecrets).toEqual(['private_key']);
    });

    it('should create an OIDC provider with manual endpoints and identifiers', async () => {
      const oidc = await createProvider({
        providerType: 'OIDC',
        providerName: oidcName,
        providerDetails: { ...OIDC_DETAILS, ...OIDC_ENDPOINTS },
        idpIdentifiers: ['corp.example.com'],
      });

      expect(oidc.providerDetails).toMatchObject(OIDC_ENDPOINTS);
      expect(oidc.idpIdentifiers).toEqual(['corp.example.com']);
    });

    it('should create a SAML provider from a metadata file', async () => {
      const saml = await createProvider({
        providerType: 'SAML',
        providerName: samlName,
        providerDetails: { MetadataFile: SAML_METADATA },
        attributeMapping: { email: 'http://schemas.xmlsoap.org/claims/emailaddress' },
      });

      expect(saml.providerDetails).toEqual({ MetadataFile: SAML_METADATA });
      expect(saml.attributeMapping).toEqual({
        email: 'http://schemas.xmlsoap.org/claims/emailaddress',
      });
    });

    it('should list every provider with its type', async () => {
      const response = await send('GET', '/identity-providers');

      const { identityProviders } = response.body as {
        identityProviders: IdentityProviderSummary[];
      };
      expect(identityProviders.map((provider) => provider.providerName).sort()).toEqual(
        ['Facebook', 'Google', 'LoginWithAmazon', 'SignInWithApple', oidcName, samlName].sort(),
      );
      expect(identityProviders.every((provider) => provider.creationDate !== null)).toBe(true);
    });

    it('should answer 409 for a second Google provider', async () => {
      const response = await send('POST', '/identity-providers', {
        providerType: 'Google',
        providerName: 'Google',
        providerDetails: { client_id: 'g', client_secret: 'g', authorize_scopes: 'openid' },
        attributeMapping: {},
        idpIdentifiers: [],
      });

      expect(response.status).toBe(409);
    });

    it('should update Google and keep its endpoints and username mapping', async () => {
      const response = await send('PUT', '/identity-providers/Google', {
        providerType: 'Google',
        providerDetails: {
          client_id: 'gid2',
          client_secret: 'gsecret2',
          authorize_scopes: 'openid',
        },
        attributeMapping: { name: 'name' },
        idpIdentifiers: [],
      });

      expect(response.status).toBe(200);
      const google = await getProvider('Google');
      expect(google.providerDetails).toMatchObject({
        client_id: 'gid2',
        authorize_scopes: 'openid',
      });
      expect(google.providerDetails).not.toHaveProperty('client_secret');
      expect(google.storedSecrets).toEqual(['client_secret']);
      expect(google.providerDetails.token_url).toMatch(/^https:\/\/www\.googleapis\.com/);
      expect(google.attributeMapping).toEqual({ username: 'sub', name: 'name' });
    });

    it('should update the manual OIDC provider with every endpoint', async () => {
      const response = await send('PUT', `/identity-providers/${oidcName}`, {
        providerType: 'OIDC',
        providerDetails: { ...OIDC_DETAILS, ...OIDC_ENDPOINTS, client_id: 'oid2' },
        attributeMapping: {},
        idpIdentifiers: [],
      });

      expect(response.status).toBe(200);
      const oidc = await getProvider(oidcName);
      expect(oidc.providerDetails).toMatchObject({ ...OIDC_ENDPOINTS, client_id: 'oid2' });
      expect(oidc.idpIdentifiers).toEqual([]);
    });

    it('should update the mapping of an issuer-only OIDC provider', async () => {
      // The emulator runs discovery when an update carries OIDC details without endpoints;
      // unchanged details are not sent, so an unreachable issuer does not block this edit
      await createProvider({
        providerType: 'OIDC',
        providerName: oidcAutoName,
        providerDetails: OIDC_DETAILS,
      });

      const response = await send('PUT', `/identity-providers/${oidcAutoName}`, {
        providerType: 'OIDC',
        providerDetails: OIDC_DETAILS,
        attributeMapping: { email: 'email' },
        idpIdentifiers: ['auto.example.com'],
      });

      expect(response.status).toBe(200);
      const oidc = await getProvider(oidcAutoName);
      expect(oidc.attributeMapping).toEqual({ username: 'sub', email: 'email' });
      expect(oidc.providerDetails).not.toHaveProperty('authorize_url');
    });

    it('should switch the SAML provider to a metadata URL', async () => {
      const response = await send('PUT', `/identity-providers/${samlName}`, {
        providerType: 'SAML',
        providerDetails: { MetadataURL: 'https://idp.example.com/metadata' },
        attributeMapping: {},
        idpIdentifiers: ['example.com'],
      });

      expect(response.status).toBe(200);
      const saml = await getProvider(samlName);
      expect(saml.providerDetails).toEqual({ MetadataURL: 'https://idp.example.com/metadata' });
      expect(saml.idpIdentifiers).toEqual(['example.com']);
    });

    it('should refuse an update that changes the provider type', async () => {
      const response = await send('PUT', '/identity-providers/Facebook', {
        providerType: 'Google',
        providerDetails: { client_id: 'x', client_secret: 'y', authorize_scopes: 'openid' },
        attributeMapping: {},
        idpIdentifiers: [],
      });

      expect(response.status).toBe(400);
    });

    it('should answer the signing certificate as PEM', async () => {
      const response = await send('GET', '/signing-certificate');

      expect(response.status).toBe(200);
      expect((response.body as { certificate: string }).certificate).toMatch(
        /^-----BEGIN CERTIFICATE-----\n[A-Za-z0-9+/=\n]+-----END CERTIFICATE-----\n$/,
      );
    });

    it('should delete a provider and then answer 404 for it', async () => {
      const deleted = await send('DELETE', '/identity-providers/Facebook');
      const described = await send('GET', '/identity-providers/Facebook');

      expect(deleted.status).toBe(204);
      expect(described.status).toBe(404);
    });
  });

  describe('Lambda triggers', () => {
    const lambda = createLiveLambdaHelpers(app);
    const functionName = uniqueName(`${PREFIX}-fn`);
    const otherFunctionName = uniqueName(`${PREFIX}-fn2`);
    let functionArn = '';
    let otherFunctionArn = '';
    let kmsKeyArn = '';
    const config = loadConfig();
    const kms = new ClientFactory(config, new EmulatorConnection(config)).provider(
      'cognito-live-kms',
      (base) => new KMSClient(base),
    );

    beforeAll(async () => {
      functionArn = await lambda.createLoggingFunction(functionName);
      otherFunctionArn = await lambda.createLoggingFunction(otherFunctionName);
      const { KeyMetadata } = await kms().send(new CreateKeyCommand({ Description: PREFIX }));
      kmsKeyArn = KeyMetadata?.Arn ?? '';
    }, LAMBDA_LIVE_TEST_TIMEOUT_MS);

    afterAll(async () => {
      await lambda.deleteLoggingFunction(functionName);
      await lambda.deleteLoggingFunction(otherFunctionName);
      await kms().send(
        new ScheduleKeyDeletionCommand({ KeyId: kmsKeyArn, PendingWindowInDays: 7 }),
      );
    });

    it('should add a trigger and keep the other pool settings', async () => {
      const response = await send('PUT', '/lambda-triggers/PreSignUp', {
        lambdaArn: functionArn,
      });

      expect(response.status).toBe(204);
      expect(await lambda.functionStatementIds(functionName)).toEqual([
        `playground-cognito-${poolId}`,
      ]);
      const pool = await getPool();
      expect(pool.lambdaTriggers).toEqual([
        { trigger: 'PreSignUp', lambdaArn: functionArn, lambdaVersion: null },
      ]);
      expect(pool.passwordPolicy.minimumLength).toBe(MINIMUM_PASSWORD_LENGTH);
      expect(pool.tags).toEqual({ team: 'providers' });
    });

    it('should add a V2 pre token generation trigger next to the first one', async () => {
      const response = await send('PUT', '/lambda-triggers/PreTokenGeneration', {
        lambdaArn: functionArn,
        lambdaVersion: 'V2_0',
      });

      expect(response.status).toBe(204);
      const pool = await getPool();
      expect(pool.lambdaTriggers).toEqual(
        expect.arrayContaining([
          { trigger: 'PreSignUp', lambdaArn: functionArn, lambdaVersion: null },
          { trigger: 'PreTokenGenerationConfig', lambdaArn: functionArn, lambdaVersion: 'V2_0' },
        ]),
      );
      expect(pool.lambdaTriggers).toHaveLength(2);
    });

    it('should edit the pre token generation trigger to another function and V1', async () => {
      const response = await send('PUT', '/lambda-triggers/PreTokenGeneration', {
        lambdaArn: otherFunctionArn,
        lambdaVersion: 'V1_0',
      });

      expect(response.status).toBe(204);
      const pool = await getPool();
      expect(pool.lambdaTriggers).toContainEqual({
        trigger: 'PreTokenGenerationConfig',
        lambdaArn: otherFunctionArn,
        lambdaVersion: 'V1_0',
      });
    });

    it('should refuse a pre token generation trigger without a version', async () => {
      const response = await send('PUT', '/lambda-triggers/PreTokenGeneration', {
        lambdaArn: functionArn,
      });

      expect(response.status).toBe(400);
    });

    it('should remove one trigger and keep the other', async () => {
      const response = await send('DELETE', '/lambda-triggers/PreTokenGeneration');

      expect(response.status).toBe(204);
      const pool = await getPool();
      expect(pool.lambdaTriggers).toEqual([
        { trigger: 'PreSignUp', lambdaArn: functionArn, lambdaVersion: null },
      ]);
      expect(pool.passwordPolicy.minimumLength).toBe(MINIMUM_PASSWORD_LENGTH);
    });

    it(
      'should hand the code of a new user to a custom email sender',
      async () => {
        // Arrange
        await send('DELETE', '/lambda-triggers/PreSignUp');
        const saved = await send('PUT', '/lambda-triggers/CustomEmailSender', {
          lambdaArn: functionArn,
          kmsKeyArn,
          loaded: [],
          loadedKmsKeyArn: null,
        });
        expect(saved.status).toBe(204);

        // Act
        await client.send(
          new AdminCreateUserCommand({
            UserPoolId: poolId,
            Username: 'sender@example.com',
            DesiredDeliveryMediums: ['EMAIL'],
            UserAttributes: [{ Name: 'email', Value: 'sender@example.com' }],
          }),
        );

        // Assert
        expect((await getPool()).lambdaKmsKeyId).toBe(kmsKeyArn);
        expect(
          await lambda.waitForLogMessage(functionName, 'CustomEmailSender_AdminCreateUser'),
        ).toBe(true);
      },
      LAMBDA_LIVE_TEST_TIMEOUT_MS,
    );

    it('should refuse a function that does not exist', async () => {
      const response = await send('PUT', '/lambda-triggers/PostConfirmation', {
        lambdaArn: `${functionArn}-gone`,
      });

      expect(response.status).toBe(404);
      expect((await getPool()).lambdaTriggers).toHaveLength(1);
    });

    it('should answer 404 when removing a trigger the pool does not have', async () => {
      const response = await send('DELETE', '/lambda-triggers/UserMigration');

      expect(response.status).toBe(404);
    });
  });
});
