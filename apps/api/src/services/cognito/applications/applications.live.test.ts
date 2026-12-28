import {
  CognitoIdentityProviderClient,
  CreateUserPoolCommand,
  DeleteUserPoolCommand,
  DeleteUserPoolDomainCommand,
  DescribeUserPoolCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { AppClientDetail } from './app-client-mappers.js';

const PREFIX = 'lc-cog-apps';
const CALLBACK_URL = 'https://example.com/callback';
const DAYS_7 = { value: 7, unit: 'days' } as const;
const MINUTES_30 = { value: 30, unit: 'minutes' } as const;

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

describeLive('Cognito applications (live)', () => {
  const app = liveApp();
  let client: CognitoIdentityProviderClient;
  let poolId = '';
  let poolPath = '';

  async function send(method: string, path: string, body?: unknown) {
    const response = await app.request(`${poolPath}${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
  }

  async function createClient(body: Record<string, unknown>): Promise<AppClientDetail> {
    const response = await send('POST', '/app-clients', body);
    expect(response.status).toBe(201);
    return (response.body as { appClient: AppClientDetail }).appClient;
  }

  beforeAll(async () => {
    client = emulatorClient();
    const created = await client.send(
      new CreateUserPoolCommand({ PoolName: uniqueName(PREFIX), UsernameAttributes: ['email'] }),
    );
    poolId = created.UserPool?.Id ?? '';
    poolPath = `/api/cognito/user-pools/${poolId}`;
  });

  afterAll(async () => {
    if (!poolId) return;
    // A pool with a domain cannot be deleted
    const { UserPool } = await client.send(new DescribeUserPoolCommand({ UserPoolId: poolId }));
    if (UserPool?.Domain) {
      await client.send(
        new DeleteUserPoolDomainCommand({ UserPoolId: poolId, Domain: UserPool.Domain }),
      );
    }
    await client.send(new DeleteUserPoolCommand({ UserPoolId: poolId }));
  });

  it('should create a traditional web client with a secret and the code flow', async () => {
    const appClient = await createClient({
      clientName: `${PREFIX}-web`,
      generateSecret: true,
      explicitAuthFlows: ['ALLOW_USER_AUTH', 'ALLOW_USER_SRP_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
      callbackUrls: [CALLBACK_URL],
      supportedIdentityProviders: ['COGNITO'],
      allowedOAuthFlows: ['code'],
      allowedOAuthScopes: ['openid', 'email', 'phone'],
      preventUserExistenceErrors: true,
    });

    expect(appClient.hasClientSecret).toBe(true);
    const secret = await send('GET', `/app-clients/${appClient.clientId}/client-secret`);
    const { clientSecret } = secret.body as { clientSecret: string };
    expect(clientSecret).toMatch(/^\w{20,}$/);
    expect(JSON.stringify(appClient)).not.toContain(clientSecret);
    expect(appClient.allowedOAuthFlows).toEqual(['code']);
    // Create answers the request order; Describe answers them sorted
    expect([...appClient.allowedOAuthScopes].sort()).toEqual(['email', 'openid', 'phone']);
    expect(appClient.preventUserExistenceErrors).toBe(true);
    expect(appClient.tokenValidity.accessToken).toEqual({ value: 60, unit: 'minutes' });
    expect(appClient.authSessionValidityMinutes).toBe(3);
  });

  it('should create single-page and mobile clients without a secret', async () => {
    for (const name of ['spa', 'mobile']) {
      const appClient = await createClient({
        clientName: `${PREFIX}-${name}`,
        generateSecret: false,
        callbackUrls: ['http://localhost:3000'],
        supportedIdentityProviders: ['COGNITO'],
        allowedOAuthFlows: ['code'],
        allowedOAuthScopes: ['openid'],
      });
      expect(appClient.hasClientSecret).toBe(false);
      const secret = await send('GET', `/app-clients/${appClient.clientId}/client-secret`);
      expect(secret.body).toEqual({ clientSecret: null });
    }
  });

  it('should refuse a code flow client without a callback URL', async () => {
    const response = await send('POST', '/app-clients', {
      clientName: `${PREFIX}-nocallback`,
      generateSecret: false,
      allowedOAuthFlows: ['code'],
      allowedOAuthScopes: ['openid'],
    });

    expect(response.status).toBe(400);
  });

  it('should create a machine-to-machine client with a resource server scope', async () => {
    const identifier = `https://${uniqueName(PREFIX)}.example.com`;
    const server = await send('POST', '/resource-servers', {
      identifier,
      name: `${PREFIX}-api`,
      scopes: [{ scopeName: 'read', scopeDescription: 'Read' }],
    });
    expect(server.status).toBe(201);

    const appClient = await createClient({
      clientName: `${PREFIX}-m2m`,
      generateSecret: true,
      explicitAuthFlows: ['ALLOW_REFRESH_TOKEN_AUTH'],
      allowedOAuthFlows: ['client_credentials'],
      allowedOAuthScopes: [`${identifier}/read`],
    });

    expect(appClient.allowedOAuthFlows).toEqual(['client_credentials']);
    expect(appClient.allowedOAuthScopes).toEqual([`${identifier}/read`]);
  });

  it('should keep the login pages when the client information is saved', async () => {
    const created = await createClient({
      clientName: `${PREFIX}-keep`,
      generateSecret: true,
      callbackUrls: [CALLBACK_URL],
      logoutUrls: ['https://example.com/signed-out'],
      supportedIdentityProviders: ['COGNITO'],
      allowedOAuthFlows: ['code'],
      allowedOAuthScopes: ['openid', 'email'],
    });

    const response = await send('PATCH', `/app-clients/${created.clientId}`, {
      clientName: `${PREFIX}-kept`,
      explicitAuthFlows: ['ALLOW_USER_PASSWORD_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
      tokenValidity: { refreshToken: DAYS_7, accessToken: MINUTES_30, idToken: MINUTES_30 },
      authSessionValidityMinutes: 10,
      enableTokenRevocation: false,
      preventUserExistenceErrors: true,
    });

    expect(response.status).toBe(200);
    const detail = await send('GET', `/app-clients/${created.clientId}`);
    const appClient = (detail.body as { appClient: AppClientDetail }).appClient;
    expect(appClient).toMatchObject({
      clientName: `${PREFIX}-kept`,
      hasClientSecret: true,
      explicitAuthFlows: ['ALLOW_USER_PASSWORD_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
      tokenValidity: { refreshToken: DAYS_7, accessToken: MINUTES_30, idToken: MINUTES_30 },
      authSessionValidityMinutes: 10,
      enableTokenRevocation: false,
      callbackUrls: [CALLBACK_URL],
      logoutUrls: ['https://example.com/signed-out'],
      allowedOAuthFlows: ['code'],
      allowedOAuthScopes: ['email', 'openid'],
    });
  });

  it('should keep the client information when the login pages are saved', async () => {
    const created = await createClient({
      clientName: `${PREFIX}-login`,
      generateSecret: false,
      explicitAuthFlows: ['ALLOW_USER_SRP_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
      tokenValidity: { refreshToken: DAYS_7, accessToken: MINUTES_30, idToken: MINUTES_30 },
    });

    const response = await send('PATCH', `/app-clients/${created.clientId}`, {
      callbackUrls: [CALLBACK_URL, 'http://localhost:3000'],
      logoutUrls: [],
      supportedIdentityProviders: ['COGNITO'],
      allowedOAuthFlows: ['code', 'implicit'],
      allowedOAuthScopes: ['openid', 'profile'],
    });

    expect(response.status).toBe(200);
    const appClient = (response.body as { appClient: AppClientDetail }).appClient;
    expect(appClient).toMatchObject({
      explicitAuthFlows: ['ALLOW_USER_SRP_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
      tokenValidity: { refreshToken: DAYS_7, accessToken: MINUTES_30, idToken: MINUTES_30 },
      callbackUrls: [CALLBACK_URL, 'http://localhost:3000'],
      allowedOAuthFlows: ['code', 'implicit'],
    });
  });

  it('should add a second client secret and refuse to delete the last one', async () => {
    const created = await createClient({ clientName: `${PREFIX}-secrets`, generateSecret: true });
    const secretsPath = `/app-clients/${created.clientId}/secrets`;

    const added = await send('POST', secretsPath);
    const listed = await send('GET', secretsPath);
    const secrets = (listed.body as { clientSecrets: { clientSecretId: string }[] }).clientSecrets;
    const [first, second] = secrets;
    const deleted = await send(
      'DELETE',
      `${secretsPath}/${encodeURIComponent(first?.clientSecretId ?? '')}`,
    );
    const lastDeleted = await send(
      'DELETE',
      `${secretsPath}/${encodeURIComponent(second?.clientSecretId ?? '')}`,
    );

    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({ clientSecret: { clientSecretValue: expect.any(String) } });
    expect(secrets).toHaveLength(2);
    expect(deleted.status).toBe(204);
    expect(lastDeleted.status).toBe(400);
  });

  it('should list and delete app clients', async () => {
    const created = await createClient({ clientName: `${PREFIX}-delete`, generateSecret: false });

    const listed = await send('GET', '/app-clients');
    const deleted = await send('DELETE', `/app-clients/${created.clientId}`);
    const missing = await send('GET', `/app-clients/${created.clientId}`);

    expect(listed.body).toMatchObject({
      appClients: expect.arrayContaining([
        { clientId: created.clientId, clientName: `${PREFIX}-delete` },
      ]),
    });
    expect(deleted.status).toBe(204);
    expect(missing.status).toBe(404);
  });

  it('should create, update and delete a resource server with a URL identifier', async () => {
    const identifier = `https://${uniqueName(PREFIX)}.example.com/v1`;
    const serverPath = `/resource-servers/${encodeURIComponent(identifier)}`;
    await send('POST', '/resource-servers', {
      identifier,
      name: `${PREFIX}-rs`,
      scopes: [
        { scopeName: 'write', scopeDescription: 'Write' },
        { scopeName: 'read', scopeDescription: 'Read' },
      ],
    });

    const updated = await send('PUT', serverPath, {
      name: `${PREFIX}-rs-2`,
      scopes: [{ scopeName: 'read', scopeDescription: 'Read only' }],
    });
    const described = await send('GET', serverPath);
    const deleted = await send('DELETE', serverPath);
    const missing = await send('GET', serverPath);

    expect(updated.status).toBe(200);
    expect(described.body).toEqual({
      resourceServer: {
        identifier,
        name: `${PREFIX}-rs-2`,
        scopes: [{ scopeName: 'read', scopeDescription: 'Read only' }],
      },
    });
    expect(deleted.status).toBe(204);
    expect(missing.status).toBe(404);
  });

  it('should create, update and delete the Cognito domain', async () => {
    const prefix = uniqueName(PREFIX);

    const created = await send('POST', '/domain', { prefix, managedLoginVersion: 2 });
    const updated = await send('PATCH', '/domain', { managedLoginVersion: 1 });
    const read = await send('GET', '/domain');
    const deleted = await send('DELETE', '/domain');
    const afterDelete = await send('GET', '/domain');

    expect(created).toEqual({
      status: 201,
      body: { domain: { prefix, managedLoginVersion: 2, status: 'ACTIVE' } },
    });
    expect(updated.body).toMatchObject({ domain: { managedLoginVersion: 1 } });
    expect(read.body).toMatchObject({ domain: { prefix, managedLoginVersion: 1 } });
    expect(deleted.status).toBe(204);
    expect(afterDelete.body).toEqual({ domain: null });
  });

  it('should refuse a domain prefix with a reserved word', async () => {
    const response = await send('POST', '/domain', {
      prefix: `cognito-${uniqueName(PREFIX)}`,
      managedLoginVersion: 2,
    });

    expect(response.status).toBe(400);
  });

  it('should switch the issuer and keep the other pool settings', async () => {
    const before = await client.send(new DescribeUserPoolCommand({ UserPoolId: poolId }));

    const response = await send('PUT', '/issuer', { issuerType: 'UPDATED' });

    const after = await client.send(new DescribeUserPoolCommand({ UserPoolId: poolId }));
    expect(response.status).toBe(204);
    expect(after.UserPool?.IssuerConfiguration?.Type).toBe('UPDATED');
    expect(after.UserPool?.Policies).toEqual(before.UserPool?.Policies);
    expect(after.UserPool?.UsernameAttributes).toEqual(['email']);
  });

  it('should create, list and delete a managed login style', async () => {
    const appClient = await createClient({ clientName: `${PREFIX}-style`, generateSecret: false });

    const created = await send('POST', '/managed-login/styles', { clientId: appClient.clientId });
    const duplicate = await send('POST', '/managed-login/styles', {
      clientId: appClient.clientId,
    });
    const listed = await send('GET', '/managed-login/styles');
    const styleId = (created.body as { style: { managedLoginBrandingId: string } }).style
      .managedLoginBrandingId;
    const deleted = await send('DELETE', `/managed-login/styles/${styleId}`);
    const afterDelete = await send('GET', '/managed-login/styles');

    expect(created.status).toBe(201);
    expect(duplicate.status).toBeGreaterThanOrEqual(400);
    expect(listed.body).toMatchObject({
      styles: expect.arrayContaining([
        expect.objectContaining({
          managedLoginBrandingId: styleId,
          appClients: [
            expect.objectContaining({
              clientId: appClient.clientId,
              clientName: `${PREFIX}-style`,
            }),
          ],
          useCognitoProvidedValues: true,
          creationDate: expect.any(String),
        }),
      ]),
    });
    expect(deleted.status).toBe(204);
    expect(afterDelete.body).toMatchObject({
      styles: expect.not.arrayContaining([
        expect.objectContaining({ managedLoginBrandingId: styleId }),
      ]),
    });
  });

  it('should create, list and delete terms documents', async () => {
    const appClient = await createClient({ clientName: `${PREFIX}-terms`, generateSecret: false });

    const created = await send('POST', '/managed-login/terms', {
      clientId: appClient.clientId,
      termsName: 'privacy-policy',
      link: 'https://example.com/privacy',
    });
    const duplicate = await send('POST', '/managed-login/terms', {
      clientId: appClient.clientId,
      termsName: 'privacy-policy',
      link: 'https://example.com/privacy-2',
    });
    const listed = await send('GET', '/managed-login/terms');
    const termsId = (created.body as { termsDocument: { termsId: string } }).termsDocument.termsId;
    const deleted = await send('DELETE', `/managed-login/terms/${termsId}`);

    expect(created.status).toBe(201);
    expect(duplicate.status).toBeGreaterThanOrEqual(400);
    expect(listed.body).toMatchObject({
      termsDocuments: [
        {
          termsId,
          clientId: appClient.clientId,
          clientName: `${PREFIX}-terms`,
          termsName: 'privacy-policy',
          termsSource: 'LINK',
          enforcement: 'NONE',
          links: { 'cognito:default': 'https://example.com/privacy' },
        },
      ],
    });
    expect(deleted.status).toBe(204);
  });

  it('should store the classic hosted UI CSS for all app clients', async () => {
    const css = '.banner-customizable { background-color: #262420; }';

    const before = await send('GET', '/managed-login/ui-customization');
    const prefix = uniqueName(PREFIX);
    await send('POST', '/domain', { prefix, managedLoginVersion: 1 });
    const saved = await send('PUT', '/managed-login/ui-customization', { css });
    const read = await send('GET', '/managed-login/ui-customization');
    await send('DELETE', '/domain');

    expect(before.body).toEqual({
      uiCustomization: { css: '', hasLogo: false, lastModifiedDate: null, requiresDomain: true },
    });
    expect(saved.status).toBe(200);
    expect(read.body).toMatchObject({ uiCustomization: { css } });
  });

  it('should list the identity providers an app client can offer', async () => {
    const response = await send('GET', '/identity-provider-options');

    expect(response).toEqual({ status: 200, body: { identityProviders: [] } });
  });
});
