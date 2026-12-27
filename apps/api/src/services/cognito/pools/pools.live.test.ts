import {
  CognitoIdentityProviderClient,
  DescribeResourceServerCommand,
  DescribeUserPoolClientCommand,
  DescribeUserPoolDomainCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { UserPoolDetail, UserPoolSummary } from '../user-pool-mappers.js';
import type { SetupResult } from './pools-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const RETURN_URL = 'https://localhost:3000/callback';
const SETUP_POOL_NAME = /^User pool - [a-z0-9]{6}$/;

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

/** The pool names come from the wizard; the app client names carry the area prefix. */
function appName(label: string): string {
  return uniqueName(`lc-cog-pools-${label}`);
}

describeLive('Cognito pools (live)', () => {
  const app = liveApp();
  const createdPoolIds: string[] = [];
  let client: CognitoIdentityProviderClient;

  async function send(path: string, method = 'GET', body?: unknown) {
    const response = await app.request(`/api/cognito${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
  }

  async function setUp(body: Record<string, unknown>): Promise<SetupResult> {
    const response = await send('/user-pools/setup', 'POST', body);
    expect(response.status, JSON.stringify(response.body)).toBe(HTTP_CREATED);
    const result = response.body as SetupResult;
    createdPoolIds.push(result.userPool.id);
    return result;
  }

  async function getPool(poolId: string): Promise<UserPoolDetail> {
    const response = await send(`/user-pools/${poolId}`);
    expect(response.status).toBe(200);
    return (response.body as { userPool: UserPoolDetail }).userPool;
  }

  async function listPools(): Promise<UserPoolSummary[]> {
    const response = await send('/user-pools');
    expect(response.status).toBe(200);
    return (response.body as { userPools: UserPoolSummary[] }).userPools;
  }

  let webPoolId = '';
  let webClientId = '';

  beforeAll(async () => {
    client = emulatorClient();
    const web = await setUp({
      applicationType: 'traditional-web',
      applicationName: appName('web'),
      signInIdentifiers: ['email'],
      selfRegistration: true,
      requiredAttributes: ['name'],
      returnUrl: RETURN_URL,
    });
    webPoolId = web.userPool.id;
    webClientId = web.appClient.clientId;
  });

  afterAll(async () => {
    for (const poolId of createdPoolIds) {
      await send(`/user-pools/${poolId}/deletion-protection`, 'PUT', {
        deletionProtection: 'INACTIVE',
      });
      const { status, body } = await send(`/user-pools/${poolId}`);
      if (status === 404) continue;
      const { domain } = (body as { userPool: UserPoolDetail }).userPool;
      await send(`/user-pools/${poolId}${domain ? `?domain=${domain}` : ''}`, 'DELETE');
    }
  });

  it('should set up a traditional web app with a domain and a secret client', async () => {
    // Act
    const pool = await getPool(webPoolId);
    const { UserPoolClient } = await client.send(
      new DescribeUserPoolClientCommand({ UserPoolId: webPoolId, ClientId: webClientId }),
    );
    const { DomainDescription } = await client.send(
      new DescribeUserPoolDomainCommand({ Domain: pool.domain ?? '' }),
    );

    // Assert
    expect(pool.name).toMatch(SETUP_POOL_NAME);
    expect(pool.tier).toBe('ESSENTIALS');
    expect(pool.usernameAttributes).toEqual(['email']);
    expect(pool.autoVerifiedAttributes).toEqual(['email']);
    expect(pool.allowAdminCreateUserOnly).toBe(false);
    expect(pool.schemaAttributes.find((attribute) => attribute.name === 'name')?.required).toBe(
      true,
    );
    expect(DomainDescription?.ManagedLoginVersion).toBe(2);
    expect(UserPoolClient?.ClientSecret).toBeTruthy();
    expect(UserPoolClient?.AllowedOAuthFlows).toEqual(['code']);
    expect(UserPoolClient?.CallbackURLs).toEqual([RETURN_URL]);
  });

  it.each(['spa', 'mobile'] as const)(
    'should set up a %s app without a client secret',
    async (applicationType) => {
      // Act
      const result = await setUp({
        applicationType,
        applicationName: appName(applicationType),
        signInIdentifiers: ['username', 'email', 'phone_number'],
        selfRegistration: false,
        requiredAttributes: [],
        returnUrl: applicationType === 'mobile' ? 'myapp://callback' : RETURN_URL,
      });

      // Assert
      const pool = await getPool(result.userPool.id);
      expect(pool.aliasAttributes).toEqual(['email', 'phone_number']);
      expect(pool.allowAdminCreateUserOnly).toBe(true);
      const { UserPoolClient } = await client.send(
        new DescribeUserPoolClientCommand({
          UserPoolId: result.userPool.id,
          ClientId: result.appClient.clientId,
        }),
      );
      expect(UserPoolClient?.ClientSecret).toBeUndefined();
      expect(UserPoolClient?.AllowedOAuthScopes).toEqual(['email', 'openid', 'phone']);
    },
  );

  it('should set up a machine-to-machine app with a resource server scope', async () => {
    // Act
    const name = appName('m2m');
    const result = await setUp({
      applicationType: 'machine-to-machine',
      applicationName: name,
      signInIdentifiers: [],
      selfRegistration: false,
      requiredAttributes: [],
    });

    // Assert
    const { UserPoolClient } = await client.send(
      new DescribeUserPoolClientCommand({
        UserPoolId: result.userPool.id,
        ClientId: result.appClient.clientId,
      }),
    );
    expect(UserPoolClient?.AllowedOAuthFlows).toEqual(['client_credentials']);
    expect(UserPoolClient?.AllowedOAuthScopes).toEqual([`${name}/read`]);
    const { ResourceServer } = await client.send(
      new DescribeResourceServerCommand({ UserPoolId: result.userPool.id, Identifier: name }),
    );
    expect(ResourceServer?.Scopes?.map((scope) => scope.ScopeName)).toEqual(['read']);
  });

  it('should set up a phone-only pool without auto-verifying the phone number', async () => {
    const result = await setUp({
      applicationType: 'spa',
      applicationName: appName('phone'),
      signInIdentifiers: ['phone_number'],
      selfRegistration: true,
      requiredAttributes: ['phone_number'],
    });

    const pool = await getPool(result.userPool.id);
    expect(pool.usernameAttributes).toEqual(['phone_number']);
    expect(pool.autoVerifiedAttributes).toEqual([]);
  });

  it('should delete the new pool again when a later step fails', async () => {
    // Arrange: the emulator refuses an http callback URL on another host
    const before = new Set((await listPools()).map((pool) => pool.id));

    // Act
    const response = await send('/user-pools/setup', 'POST', {
      applicationType: 'spa',
      applicationName: appName('fail'),
      signInIdentifiers: ['email'],
      selfRegistration: true,
      requiredAttributes: [],
      returnUrl: 'http://example.com/callback',
    });

    // Assert
    expect(response.status).toBe(400);
    const leftovers = (await listPools()).filter(
      (pool) => !before.has(pool.id) && SETUP_POOL_NAME.test(pool.name),
    );
    expect(leftovers).toEqual([]);
  });

  it('should list the pools with their single Region', async () => {
    const pools = await listPools();

    expect(pools.find((pool) => pool.id === webPoolId)?.replicaRegions).toEqual(['us-east-1']);
  });

  it('should rename the pool', async () => {
    const name = uniqueName('lc-cog-pools-renamed');

    const response = await send(`/user-pools/${webPoolId}/name`, 'PATCH', { name });

    expect(response.status).toBe(HTTP_NO_CONTENT);
    const pool = await getPool(webPoolId);
    expect(pool.name).toBe(name);
    expect(pool.domain).not.toBeNull();
  });

  it('should switch the feature plan to Plus and back', async () => {
    const toPlus = await send(`/user-pools/${webPoolId}/feature-plan`, 'PUT', { tier: 'PLUS' });
    const planAfterPlus = (await getPool(webPoolId)).tier;
    const toEssentials = await send(`/user-pools/${webPoolId}/feature-plan`, 'PUT', {
      tier: 'ESSENTIALS',
    });

    expect(toPlus.status).toBe(HTTP_NO_CONTENT);
    expect(planAfterPlus).toBe('PLUS');
    expect(toEssentials.status).toBe(HTTP_NO_CONTENT);
    expect((await getPool(webPoolId)).tier).toBe('ESSENTIALS');
  });

  it('should replace the tags of the pool', async () => {
    // Act
    await send(`/user-pools/${webPoolId}/tags`, 'PUT', { tags: { team: 'lc', env: 'dev' } });
    const replaced = await send(`/user-pools/${webPoolId}/tags`, 'PUT', {
      tags: { env: 'test', empty: '' },
    });
    const listed = await send(`/user-pools/${webPoolId}/tags`);

    // Assert
    expect(replaced.status).toBe(HTTP_NO_CONTENT);
    expect(listed.body).toEqual({ tags: { env: 'test', empty: '' } });
  });

  it('should answer the provisioned limit of a category', async () => {
    const response = await send('/provisioned-limits/UserCreation');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      limit: { category: 'UserCreation', provisionedLimitValue: expect.any(Number) },
    });
  });

  it('should keep a pool and its domain until the user permits to delete the domain', async () => {
    const { domain } = await getPool(webPoolId);

    const refused = await send(`/user-pools/${webPoolId}`, 'DELETE');

    expect(domain).not.toBeNull();
    expect(refused.status).toBe(409);
    expect((await getPool(webPoolId)).domain).toBe(domain);
  });

  it('should refuse to delete a protected pool until protection is off', async () => {
    // Arrange
    const protect = await send(`/user-pools/${webPoolId}/deletion-protection`, 'PUT', {
      deletionProtection: 'ACTIVE',
    });

    const { domain } = await getPool(webPoolId);
    const deletePath = `/user-pools/${webPoolId}?domain=${domain}`;

    // Act
    const refused = await send(deletePath, 'DELETE');
    const afterRefusal = await getPool(webPoolId);
    await send(`/user-pools/${webPoolId}/deletion-protection`, 'PUT', {
      deletionProtection: 'INACTIVE',
    });
    const deleted = await send(deletePath, 'DELETE');

    // Assert
    expect(protect.status).toBe(HTTP_NO_CONTENT);
    expect(refused.status).toBe(400);
    expect(JSON.stringify(refused.body)).toContain('deletion protection is activated');
    expect(afterRefusal.domain).toBe(domain);
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect((await send(`/user-pools/${webPoolId}`)).status).toBe(404);
  });
});
