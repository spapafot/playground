import type { CognitoIdentityClient } from '@aws-sdk/client-cognito-identity';
import {
  CognitoIdentityProviderClient,
  CreateResourceServerCommand,
  CreateUserPoolClientCommand,
  CreateUserPoolDomainCommand,
  DescribeResourceServerCommand,
  DescribeUserPoolClientCommand,
  DescribeUserPoolDomainCommand,
  ResourceNotFoundException,
} from '@aws-sdk/client-cognito-identity-provider';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { LambdaClient } from '@aws-sdk/client-lambda';
import type { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { NodeHttpHandler } from '@smithy/node-http-handler';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { toApiError } from '../../../emulator/errors.js';
import type { CognitoContext } from '../cognito-context.js';
import { createApplicationsRoutes } from './routes.js';

const POOL_ID = 'us-east-1_abc123';
const POOL_PATH = `/user-pools/${POOL_ID}`;
const IDENTIFIER = 'https://api.example.com/v1';

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const cognito = new CognitoIdentityProviderClient({ region: 'us-east-1' });

function createApp(): Hono {
  const context: CognitoContext = {
    cognito: () => cognito,
    cognitoIdentity: () => ({}) as CognitoIdentityClient,
    iam: () => ({}) as IAMClient,
    lambda: () => ({}) as LambdaClient,
    wafv2: () => ({}) as WAFV2Client,
    emulatorHttp: () => ({}) as NodeHttpHandler,
    emulatorEndpoint: 'https://127.0.0.1:9297',
  };
  const app = new Hono().route('/', createApplicationsRoutes(context));
  // The same mapping the API applies to every error
  app.onError((error, c) => {
    const apiError = toApiError(error);
    return c.json({ error: { code: apiError.code, message: apiError.message } }, apiError.status);
  });
  return app;
}

async function call(path: string, method = 'GET', body?: unknown) {
  const response = await createApp().request(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
}

beforeEach(() => {
  cognitoMock.reset();
});

describe('app client routes', () => {
  it('should answer 201 with the created client', async () => {
    cognitoMock.on(CreateUserPoolClientCommand).resolves({
      UserPoolClient: { ClientId: 'abc', ClientName: 'lc-cog-apps-web', ClientSecret: 'hidden' },
    });

    const response = await call(`${POOL_PATH}/app-clients`, 'POST', {
      clientName: 'lc-cog-apps-web',
      generateSecret: true,
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ appClient: { clientId: 'abc', hasClientSecret: true } });
    expect(JSON.stringify(response.body)).not.toContain('hidden');
  });

  it('should answer the client secret only to its own route', async () => {
    cognitoMock.on(DescribeUserPoolClientCommand).resolves({
      UserPoolClient: { ClientId: 'abc', ClientName: 'lc-cog-apps-web', ClientSecret: 'hidden' },
    });

    const detail = await call(`${POOL_PATH}/app-clients/abc`, 'GET');
    const secret = await call(`${POOL_PATH}/app-clients/abc/client-secret`, 'GET');

    expect(JSON.stringify(detail.body)).not.toContain('hidden');
    expect(secret.body).toEqual({ clientSecret: 'hidden' });
  });

  it.each([
    ['a name with a slash', { clientName: 'a/b', generateSecret: false }],
    ['no generateSecret', { clientName: 'web' }],
    [
      'an auth session over 15 minutes',
      { clientName: 'web', generateSecret: false, authSessionValidityMinutes: 16 },
    ],
    [
      'an unknown OAuth flow',
      { clientName: 'web', generateSecret: false, allowedOAuthFlows: ['password'] },
    ],
    [
      'an empty list of readable attributes',
      { clientName: 'web', generateSecret: false, readAttributes: [] },
    ],
  ])('should refuse %s without calling Cognito', async (_case, body) => {
    const response = await call(`${POOL_PATH}/app-clients`, 'POST', body);

    expect(response.status).toBe(400);
    expect(cognitoMock.commandCalls(CreateUserPoolClientCommand)).toHaveLength(0);
  });

  it('should answer 404 for a client that does not exist', async () => {
    cognitoMock.on(DescribeUserPoolClientCommand).rejects(
      new ResourceNotFoundException({
        message: 'User pool client does not exist.',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    const response = await call(`${POOL_PATH}/app-clients/missing`);

    expect(response.status).toBe(404);
  });

  it('should refuse a pool ID that is not one', async () => {
    const response = await call('/user-pools/not-a-pool/app-clients');

    expect(response.status).toBe(400);
  });
});

describe('resource server routes', () => {
  it('should decode an identifier URL from the path', async () => {
    cognitoMock.on(DescribeResourceServerCommand).resolves({
      ResourceServer: { Identifier: IDENTIFIER, Name: 'api', Scopes: [] },
    });

    const response = await call(`${POOL_PATH}/resource-servers/${encodeURIComponent(IDENTIFIER)}`);

    expect(response.status).toBe(200);
    expect(cognitoMock.commandCalls(DescribeResourceServerCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      Identifier: IDENTIFIER,
    });
  });

  it('should refuse a scope name with a slash', async () => {
    const response = await call(`${POOL_PATH}/resource-servers`, 'POST', {
      identifier: IDENTIFIER,
      name: 'api',
      scopes: [{ scopeName: 'a/b', scopeDescription: 'd' }],
    });

    expect(response.status).toBe(400);
    expect(cognitoMock.commandCalls(CreateResourceServerCommand)).toHaveLength(0);
  });
});

describe('domain routes', () => {
  it('should create a prefix domain and answer it with 201', async () => {
    cognitoMock.on(CreateUserPoolDomainCommand).resolves({ ManagedLoginVersion: 2 });
    cognitoMock.on(DescribeUserPoolDomainCommand).resolves({
      DomainDescription: { Domain: 'my-app', Status: 'ACTIVE', ManagedLoginVersion: 2 },
    });

    const response = await call(`${POOL_PATH}/domain`, 'POST', {
      prefix: 'my-app',
      managedLoginVersion: 2,
    });

    expect(response).toEqual({
      status: 201,
      body: { domain: { prefix: 'my-app', managedLoginVersion: 2, status: 'ACTIVE' } },
    });
  });

  it.each([['My-App'], ['-app'], ['app-'], ['my.app']])(
    'should refuse the prefix %s',
    async (prefix) => {
      const response = await call(`${POOL_PATH}/domain`, 'POST', {
        prefix,
        managedLoginVersion: 2,
      });

      expect(response.status).toBe(400);
      expect(cognitoMock.commandCalls(CreateUserPoolDomainCommand)).toHaveLength(0);
    },
  );

  it('should refuse a managed login version other than 1 or 2', async () => {
    const response = await call(`${POOL_PATH}/domain`, 'PATCH', { managedLoginVersion: 3 });

    expect(response.status).toBe(400);
  });
});

describe('managed login routes', () => {
  it('should refuse a terms name Cognito does not know', async () => {
    const response = await call(`${POOL_PATH}/managed-login/terms`, 'POST', {
      clientId: 'abc',
      termsName: 'cookies',
      link: 'https://example.com/cookies',
    });

    expect(response.status).toBe(400);
  });

  it('should refuse a style ID that is not a UUID', async () => {
    const response = await call(`${POOL_PATH}/managed-login/styles/not-an-id`, 'DELETE');

    expect(response.status).toBe(400);
  });
});
