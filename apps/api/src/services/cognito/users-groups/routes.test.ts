import type { CognitoIdentityClient } from '@aws-sdk/client-cognito-identity';
import {
  AdminCreateUserCommand,
  AdminDisableUserCommand,
  AdminListUserSessionsCommand,
  AdminRevokeUserSessionCommand,
  CognitoIdentityProviderClient,
  GetGroupCommand,
  ListUsersCommand,
  ResourceNotFoundException,
} from '@aws-sdk/client-cognito-identity-provider';
import { CreateRoleCommand, IAMClient, PutRolePolicyCommand } from '@aws-sdk/client-iam';
import type { LambdaClient } from '@aws-sdk/client-lambda';
import type { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { NodeHttpHandler } from '@smithy/node-http-handler';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { toApiError } from '../../../emulator/errors.js';
import type { CognitoContext } from '../cognito-context.js';
import { MAX_IMPORT_CSV_BYTES, createUsersGroupsRoutes } from './routes.js';

const POOL_ID = 'us-east-1_abc123';
const BASE = `/user-pools/${POOL_ID}`;
const HTTP_NO_CONTENT = 204;
const ROLE_ARN = 'arn:aws:iam::000000000000:role/service-role/importer';

const credentials = { accessKeyId: 'key', secretAccessKey: 'secret' };
const cognitoMock = mockClient(CognitoIdentityProviderClient);
const iamMock = mockClient(IAMClient);

function createApp() {
  const context: CognitoContext = {
    cognito: () => new CognitoIdentityProviderClient({ region: 'us-east-1', credentials }),
    cognitoIdentity: () => ({}) as CognitoIdentityClient,
    iam: () => new IAMClient({ region: 'us-east-1', credentials }),
    lambda: () => ({}) as LambdaClient,
    wafv2: () => ({}) as WAFV2Client,
    emulatorHttp: () => ({ handle: async () => ({}) }) as unknown as NodeHttpHandler,
    emulatorEndpoint: 'https://127.0.0.1:9297',
  };
  // The same error mapping the real app applies
  return new Hono().route('/', createUsersGroupsRoutes(context)).onError((error, c) => {
    const apiError = toApiError(error);
    return c.json({ error: { code: apiError.code, message: apiError.message } }, apiError.status);
  });
}

interface ResponseBody {
  users?: { userName: string }[];
  user?: { userName: string };
  error?: { code: string; message: string };
}

async function call(path: string, method = 'GET', body?: unknown) {
  const response = await createApp().request(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseBody =
    response.status === HTTP_NO_CONTENT ? null : ((await response.json()) as ResponseBody);
  return { status: response.status, body: responseBody };
}

beforeEach(() => {
  cognitoMock.reset();
  iamMock.reset();
});

describe('users routes', () => {
  it('should list users under "users" with the filter built from the query', async () => {
    cognitoMock.on(ListUsersCommand).resolves({ Users: [{ Username: 'ana' }] });

    const response = await call(`${BASE}/users?property=email&value=ana`);

    expect(response.status).toBe(200);
    expect(response.body?.users?.map((user) => user.userName)).toEqual(['ana']);
    expect(cognitoMock.commandCalls(ListUsersCommand)[0]?.args[0].input.Filter).toBe(
      'email ^= "ana"',
    );
  });

  it('should answer 400 for a property ListUsers cannot filter by', async () => {
    const response = await call(`${BASE}/users?property=custom:team&value=a`);

    expect(response.status).toBe(400);
    expect(cognitoMock.calls()).toHaveLength(0);
  });

  it('should answer 201 with the created user', async () => {
    cognitoMock.on(AdminCreateUserCommand).resolves({ User: { Username: 'ana' } });

    const response = await call(`${BASE}/users`, 'POST', { userName: 'ana', invitation: 'NONE' });

    expect(response.status).toBe(201);
    expect(response.body?.user?.userName).toBe('ana');
  });

  it('should refuse an email invitation without an email address', async () => {
    const response = await call(`${BASE}/users`, 'POST', { userName: 'ana', invitation: 'EMAIL' });

    expect(response.status).toBe(400);
    expect(response.body?.error?.message).toContain('email');
  });

  it('should refuse a change to sub', async () => {
    const response = await call(`${BASE}/users/ana/attributes`, 'PUT', {
      attributes: [],
      removedAttributeNames: ['sub'],
    });

    expect(response.status).toBe(400);
  });

  it('should decode an encoded user name before calling Cognito', async () => {
    cognitoMock.on(AdminDisableUserCommand).resolves({});

    const response = await call(`${BASE}/users/${encodeURIComponent('team/ana')}/disable`, 'POST');

    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect(cognitoMock.commandCalls(AdminDisableUserCommand)[0]?.args[0].input.Username).toBe(
      'team/ana',
    );
  });

  it('should answer 400 for a malformed pool ID', async () => {
    const response = await call('/user-pools/not-a-pool/users');

    expect(response.status).toBe(400);
  });
});

describe('user sessions routes', () => {
  const SESSION_ID = 'tkn0123456789abcdefghijklmno';

  it('should list the sessions of a user, also those without an app client', async () => {
    const createDate = new Date('2026-12-28T10:00:00Z');
    cognitoMock.on(AdminListUserSessionsCommand).resolves({
      Sessions: [
        {
          SessionId: SESSION_ID,
          SessionType: 'TOKEN',
          ClientId: 'client-1',
          CreateDate: createDate,
          LastActiveDate: createDate,
        },
        { SessionId: 'sso0123456789abcdefghijklmno', SessionType: 'SSO', CreateDate: createDate },
      ],
    });

    const { body } = await call(`${BASE}/users/anna/sessions`);

    expect(body).toEqual({
      sessions: [
        {
          sessionId: SESSION_ID,
          type: 'TOKEN',
          clientId: 'client-1',
          createdDate: createDate.toISOString(),
          lastActiveDate: createDate.toISOString(),
        },
        {
          sessionId: 'sso0123456789abcdefghijklmno',
          type: 'SSO',
          clientId: null,
          createdDate: createDate.toISOString(),
          lastActiveDate: null,
        },
      ],
    });
  });

  it('should revoke one session and refuse an ID that is none', async () => {
    cognitoMock.on(AdminRevokeUserSessionCommand).resolves({});

    const revoked = await call(`${BASE}/users/anna/sessions/${SESSION_ID}`, 'DELETE');
    const refused = await call(`${BASE}/users/anna/sessions/x`, 'DELETE');

    expect([revoked.status, refused.status]).toEqual([HTTP_NO_CONTENT, 400]);
    expect(
      cognitoMock.commandCalls(AdminRevokeUserSessionCommand).map(({ args }) => args[0].input),
    ).toEqual([{ UserPoolId: POOL_ID, Username: 'anna', SessionId: SESSION_ID }]);
  });
});

describe('groups routes', () => {
  it('should refuse a group name with a space', async () => {
    const response = await call(`${BASE}/groups`, 'POST', { groupName: 'my group' });

    expect(response.status).toBe(400);
  });

  it('should answer 404 for a group that does not exist', async () => {
    cognitoMock.on(GetGroupCommand).rejects(
      new ResourceNotFoundException({
        message: 'Group not found.',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    const response = await call(`${BASE}/groups/missing`);

    expect(response).toEqual({
      status: 404,
      body: { error: { code: 'ResourceNotFoundException', message: 'Group not found.' } },
    });
  });

  it('should refuse a negative precedence', async () => {
    const response = await call(`${BASE}/groups/admins`, 'PUT', {
      description: '',
      precedence: -1,
    });

    expect(response.status).toBe(400);
  });
});

describe('import routes', () => {
  it('should refuse a CSV over the size limit', async () => {
    const response = await call(`${BASE}/import-jobs`, 'POST', {
      jobName: 'lc-import',
      cloudWatchLogsRoleArn: ROLE_ARN,
      csv: 'a'.repeat(MAX_IMPORT_CSV_BYTES + 1),
    });

    expect(response.status).toBe(400);
  });

  it('should answer 201 with the created import role', async () => {
    iamMock.on(CreateRoleCommand).resolves({
      Role: {
        RoleName: 'importer',
        Arn: ROLE_ARN,
        Path: '/service-role/',
        RoleId: 'AROA',
        CreateDate: new Date(),
      },
    });
    iamMock.on(PutRolePolicyCommand).resolves({});

    const response = await call(`${BASE}/import-roles`, 'POST', { roleName: 'importer' });

    expect(response).toEqual({
      status: 201,
      body: { role: { roleName: 'importer', arn: ROLE_ARN } },
    });
  });

  it('should refuse a role name IAM does not allow', async () => {
    const response = await call(`${BASE}/import-roles`, 'POST', { roleName: 'has space' });

    expect(response.status).toBe(400);
  });
});
