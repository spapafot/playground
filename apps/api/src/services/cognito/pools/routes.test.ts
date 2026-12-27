import {
  CognitoIdentityProviderClient,
  CreateUserPoolClientCommand,
  CreateUserPoolCommand,
  CreateUserPoolDomainCommand,
  DeleteUserPoolCommand,
  DeleteUserPoolDomainCommand,
  DescribeUserPoolCommand,
  DescribeUserPoolDomainCommand,
  GetProvisionedLimitCommand,
  ListTagsForResourceCommand,
  ListUserPoolReplicasCommand,
  ListUserPoolsCommand,
  TagResourceCommand,
  UpdateUserPoolCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  AssociateWebACLCommand,
  DisassociateWebACLCommand,
  GetWebACLForResourceCommand,
  type WebACL,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CognitoContext } from '../cognito-context.js';
import { createPoolsRoutes } from './routes.js';

const HTTP_NO_CONTENT = 204;
const POOL_ID = 'us-east-1_abc123';
const POOL_ARN = `arn:aws:cognito-idp:us-east-1:000000000000:userpool/${POOL_ID}`;

const WEB_ACL_ARN = 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl/lc-cog/1';

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const wafMock = mockClient(WAFV2Client);
const wafv2 = new WAFV2Client({ region: 'us-east-1' });
const client = new CognitoIdentityProviderClient({
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
});
const context = {
  cognito: () => client,
  wafv2: () => wafv2,
  emulatorEndpoint: 'https://127.0.0.1:9297',
} as unknown as CognitoContext;
const routes = createPoolsRoutes(context);

async function call(path: string, method = 'GET', body?: unknown) {
  const response = await routes.request(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseBody = response.status === HTTP_NO_CONTENT ? null : await response.json();
  return { status: response.status, body: responseBody as Record<string, unknown> | null };
}

const VALID_SETUP = {
  applicationType: 'traditional-web',
  applicationName: 'My web app - abc123',
  signInIdentifiers: ['email'],
  selfRegistration: true,
  requiredAttributes: ['name'],
  returnUrl: 'https://localhost:3000/callback',
};

function mockPool(): void {
  cognitoMock.on(DescribeUserPoolCommand).resolves({
    UserPool: { Id: POOL_ID, Name: 'lc-cog-pool', Arn: POOL_ARN, MfaConfiguration: 'OFF' },
  });
}

beforeEach(() => {
  cognitoMock.reset();
  wafMock.reset();
  wafMock.on(GetWebACLForResourceCommand).resolves({});
});

describe('Cognito pools routes', () => {
  it('should list the pools under "userPools"', async () => {
    cognitoMock.on(ListUserPoolsCommand).resolves({
      UserPools: [{ Id: POOL_ID, Name: 'lc-cog-pool', ReplicaRegions: ['us-east-1'] }],
    });

    const response = await call('/user-pools');

    expect(response).toEqual({
      status: 200,
      body: {
        userPools: [
          {
            id: POOL_ID,
            name: 'lc-cog-pool',
            creationDate: null,
            lastModifiedDate: null,
            replicaRegions: ['us-east-1'],
          },
        ],
      },
    });
  });

  describe('POST /user-pools/setup', () => {
    it('should answer 201 with the new pool and app client', async () => {
      // Arrange
      cognitoMock
        .on(CreateUserPoolCommand)
        .resolves({ UserPool: { Id: POOL_ID, Name: 'User pool - abc123' } });
      cognitoMock.on(CreateUserPoolDomainCommand).resolves({});
      cognitoMock.on(CreateUserPoolClientCommand).resolves({
        UserPoolClient: { ClientId: 'client-1', ClientName: VALID_SETUP.applicationName },
      });

      // Act
      const response = await call('/user-pools/setup', 'POST', VALID_SETUP);

      // Assert
      expect(response).toEqual({
        status: 201,
        body: {
          userPool: { id: POOL_ID, name: 'User pool - abc123' },
          appClient: { clientId: 'client-1', clientName: VALID_SETUP.applicationName },
        },
      });
      const created = cognitoMock.commandCalls(CreateUserPoolCommand)[0]?.args[0].input;
      expect(created?.PoolName).toMatch(/^User pool - [a-z0-9]{6}$/);
      expect(created?.Schema).toEqual([{ Name: 'name', Required: true, Mutable: true }]);
    });

    it.each([
      ['no sign-in identifier', { signInIdentifiers: [] }, 'signInIdentifiers'],
      [
        'username alone without email or phone required',
        { signInIdentifiers: ['username'], requiredAttributes: ['name'] },
        'requiredAttributes',
      ],
      ['an app name with parentheses', { applicationName: 'My app (test)' }, 'applicationName'],
      ['an app name over 128 characters', { applicationName: 'a'.repeat(129) }, 'applicationName'],
      ['a return URL with a fragment', { returnUrl: 'https://example.com/#top' }, 'returnUrl'],
      ['a return URL without a scheme', { returnUrl: 'example.com' }, 'returnUrl'],
      ['an unknown attribute', { requiredAttributes: ['shoe_size'] }, 'requiredAttributes'],
    ])('should answer 400 for %s', async (_label, overrides, field) => {
      const response = await call('/user-pools/setup', 'POST', { ...VALID_SETUP, ...overrides });

      expect(response.status).toBe(400);
      expect(JSON.stringify(response.body)).toContain(field);
      expect(cognitoMock.commandCalls(CreateUserPoolCommand)).toHaveLength(0);
    });

    it('should accept a machine-to-machine app without sign-in options or return URL', async () => {
      cognitoMock.on(CreateUserPoolCommand).resolves({ UserPool: { Id: POOL_ID, Name: 'p' } });
      cognitoMock.on(CreateUserPoolClientCommand).resolves({ UserPoolClient: { ClientId: 'c' } });

      const response = await call('/user-pools/setup', 'POST', {
        applicationType: 'machine-to-machine',
        applicationName: 'My M2M app - abc123',
        signInIdentifiers: [],
        selfRegistration: false,
        requiredAttributes: [],
      });

      expect(response.status).toBe(201);
    });
  });

  it('should delete a pool and answer 204', async () => {
    mockPool();
    cognitoMock.on(DeleteUserPoolCommand).resolves({});

    const response = await call(`/user-pools/${POOL_ID}`, 'DELETE');

    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect(cognitoMock.commandCalls(DeleteUserPoolCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
    });
  });

  it.each([
    { query: 'domain=orders', customDomain: undefined, domains: ['orders'] },
    {
      query: 'domain=orders&domain=auth.example.com',
      customDomain: 'auth.example.com',
      domains: ['orders', 'auth.example.com'],
    },
  ])('should delete the domains of ?$query with the pool', async (row) => {
    // Arrange
    cognitoMock.on(DescribeUserPoolCommand).resolves({
      UserPool: { Id: POOL_ID, Arn: POOL_ARN, Domain: 'orders', CustomDomain: row.customDomain },
    });
    cognitoMock.on(ListUserPoolReplicasCommand).resolves({ UserPoolReplicas: [] });
    cognitoMock.on(DescribeUserPoolDomainCommand).resolves({});
    cognitoMock.on(DeleteUserPoolDomainCommand).resolves({});
    cognitoMock.on(DeleteUserPoolCommand).resolves({});

    // Act
    const response = await call(`/user-pools/${POOL_ID}?${row.query}`, 'DELETE');

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect(
      cognitoMock
        .commandCalls(DeleteUserPoolDomainCommand)
        .map((sent) => sent.args[0].input.Domain)
        .sort(),
    ).toEqual([...row.domains].sort());
    expect(cognitoMock.commandCalls(DeleteUserPoolCommand)).toHaveLength(1);
  });

  it('should put the web ACL back on when the pool cannot be deleted', async () => {
    mockPool();
    cognitoMock.on(DeleteUserPoolCommand).rejects(new Error('Deletion protection is on'));
    wafMock.on(GetWebACLForResourceCommand).resolves({ WebACL: { ARN: WEB_ACL_ARN } as WebACL });

    await call(`/user-pools/${POOL_ID}`, 'DELETE').catch(() => undefined);

    expect(wafMock.commandCalls(DisassociateWebACLCommand)).toHaveLength(1);
    expect(wafMock.commandCalls(AssociateWebACLCommand)[0]?.args[0].input).toEqual({
      ResourceArn: POOL_ARN,
      WebACLArn: WEB_ACL_ARN,
    });
  });

  it('should answer 400 for a pool ID that is not one', async () => {
    const response = await call('/user-pools/not-a-pool-id', 'DELETE');

    expect(response.status).toBe(400);
  });

  it('should rename the pool and answer 204', async () => {
    mockPool();
    cognitoMock.on(UpdateUserPoolCommand).resolves({});

    const response = await call(`/user-pools/${POOL_ID}/name`, 'PATCH', { name: 'renamed pool' });

    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect(cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input.PoolName).toBe(
      'renamed pool',
    );
  });

  it.each([
    ['an empty name', { name: '' }],
    ['a name with a slash', { name: 'a/b' }],
  ])('should refuse to rename to %s', async (_label, body) => {
    const response = await call(`/user-pools/${POOL_ID}/name`, 'PATCH', body);

    expect(response.status).toBe(400);
  });

  it('should switch the feature plan and refuse Lite', async () => {
    mockPool();
    cognitoMock.on(UpdateUserPoolCommand).resolves({});

    const switched = await call(`/user-pools/${POOL_ID}/feature-plan`, 'PUT', { tier: 'PLUS' });
    const lite = await call(`/user-pools/${POOL_ID}/feature-plan`, 'PUT', { tier: 'LITE' });

    expect(switched.status).toBe(HTTP_NO_CONTENT);
    expect(lite.status).toBe(400);
    expect(cognitoMock.commandCalls(UpdateUserPoolCommand)).toHaveLength(1);
  });

  it('should save deletion protection and answer 204', async () => {
    mockPool();
    cognitoMock.on(UpdateUserPoolCommand).resolves({});

    const response = await call(`/user-pools/${POOL_ID}/deletion-protection`, 'PUT', {
      deletionProtection: 'ACTIVE',
    });

    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect(
      cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input.DeletionProtection,
    ).toBe('ACTIVE');
  });

  it('should answer the tags as a map and replace them', async () => {
    // Arrange
    mockPool();
    cognitoMock.on(ListTagsForResourceCommand).resolves({ Tags: { team: 'lc' } });
    cognitoMock.on(TagResourceCommand).resolves({});

    // Act
    const listed = await call(`/user-pools/${POOL_ID}/tags`);
    const replaced = await call(`/user-pools/${POOL_ID}/tags`, 'PUT', {
      tags: { team: 'lc', env: 'dev' },
    });

    // Assert
    expect(listed).toEqual({ status: 200, body: { tags: { team: 'lc' } } });
    expect(replaced.status).toBe(HTTP_NO_CONTENT);
    expect(cognitoMock.commandCalls(TagResourceCommand)[0]?.args[0].input.Tags).toEqual({
      env: 'dev',
    });
  });

  it('should refuse an empty tag key', async () => {
    const response = await call(`/user-pools/${POOL_ID}/tags`, 'PUT', { tags: { '': 'x' } });

    expect(response.status).toBe(400);
  });

  it('should answer a provisioned limit and refuse a category the emulator does not know', async () => {
    cognitoMock.on(GetProvisionedLimitCommand).resolves({
      Limit: {
        LimitDefinition: {
          LimitClass: 'API_CATEGORY',
          Attributes: { Category: 'UserAuthentication' },
        },
        ProvisionedLimitValue: 120,
        FreeLimitValue: 120,
      },
    });

    const known = await call('/provisioned-limits/UserAuthentication');
    const unknown = await call('/provisioned-limits/UserToken');

    expect(known).toEqual({
      status: 200,
      body: {
        limit: { category: 'UserAuthentication', provisionedLimitValue: 120, freeLimitValue: 120 },
      },
    });
    expect(unknown.status).toBe(400);
  });
});
