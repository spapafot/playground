import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type {
  AccessKeyDetail,
  AccountSummary,
  AttachedPolicy,
  CreatedAccessKey,
  GroupSummary,
  PolicyDetail,
  PolicyEntity,
  PolicySummary,
  RoleDetail,
  RoleSummary,
  UserDetail,
  UserSummary,
} from './iam-mappers.js';

const NAME_PREFIX = 'lc-iam';
const BASIC_EXECUTION_ARN = 'arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole';
const LAMBDA_TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' },
  ],
});
const EVENTS_TRUST_POLICY = LAMBDA_TRUST_POLICY.replace('lambda', 'events');
const LOGS_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [{ Effect: 'Allow', Action: 'logs:*', Resource: '*' }],
});
const S3_POLICY = LOGS_POLICY.replace('logs:*', 's3:*');

const app = liveApp();
const createdRoles: string[] = [];
const createdPolicies: string[] = [];
const createdUsers: string[] = [];
const createdGroups: string[] = [];

function sendJson(path: string, method: string, body?: unknown) {
  return app.request(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function getJson<T>(path: string): Promise<T> {
  const response = await app.request(path);
  expect(response.status).toBe(200);
  return (await response.json()) as T;
}

function policyPath(policyArn: string): string {
  return `/api/iam/policies/${encodeURIComponent(policyArn)}`;
}

async function createPolicy(policyName: string, document = LOGS_POLICY): Promise<PolicySummary> {
  const response = await sendJson('/api/iam/policies', 'POST', { policyName, document });
  expect(response.status).toBe(201);
  const { policy } = (await response.json()) as { policy: PolicySummary };
  createdPolicies.push(policy.arn);
  return policy;
}

afterAll(async () => {
  // The API's deletes detach policies, keys and members first, so order does not matter
  for (const roleName of createdRoles) await sendJson(`/api/iam/roles/${roleName}`, 'DELETE');
  for (const userName of createdUsers) await sendJson(`/api/iam/users/${userName}`, 'DELETE');
  for (const groupName of createdGroups) await sendJson(`/api/iam/groups/${groupName}`, 'DELETE');
  for (const policyArn of createdPolicies) await sendJson(policyPath(policyArn), 'DELETE');
});

describeLive('IAM against the emulator', () => {
  it('should create a role with a managed policy, edit it and delete it with its policies', async () => {
    // Arrange
    const roleName = uniqueName(`${NAME_PREFIX}-role`);
    createdRoles.push(roleName);
    const rolePath = `/api/iam/roles/${roleName}`;

    // Act
    const created = await sendJson('/api/iam/roles', 'POST', {
      roleName,
      trustPolicy: LAMBDA_TRUST_POLICY,
      description: 'Runs the orders function',
      tags: { team: 'payments' },
      policyArns: [BASIC_EXECUTION_ARN],
    });
    await sendJson(`${rolePath}/inline-policies/inline-logs`, 'PUT', { document: LOGS_POLICY });
    const trustUpdate = await sendJson(`${rolePath}/trust-policy`, 'PUT', {
      document: EVENTS_TRUST_POLICY,
    });
    const tagsUpdate = await sendJson(`${rolePath}/tags`, 'PUT', { tags: { stage: 'dev' } });

    // Assert
    expect(created.status).toBe(201);
    expect(trustUpdate.status).toBe(204);
    expect(tagsUpdate.status).toBe(204);
    const { roles } = await getJson<{ roles: RoleSummary[] }>('/api/iam/roles');
    expect(roles.find((role) => role.roleName === roleName)).toMatchObject({
      description: 'Runs the orders function',
      trustedEntities: ['AWS Service: events'],
    });
    const { role } = await getJson<{ role: RoleDetail }>(rolePath);
    expect(role.trustPolicy).toBe(EVENTS_TRUST_POLICY);
    expect(role.tags).toEqual({ stage: 'dev' });
    const { policies } = await getJson<{ policies: AttachedPolicy[] }>(`${rolePath}/policies`);
    expect(policies.map((policy) => [policy.policyName, policy.type])).toEqual([
      ['AWSLambdaBasicExecutionRole', 'AWS managed'],
      ['inline-logs', 'Customer inline'],
    ]);

    const deleted = await sendJson(rolePath, 'DELETE');
    expect(deleted.status).toBe(204);
    expect((await app.request(rolePath)).status).toBe(404);
  });

  it('should answer 409 for a role name that is taken', async () => {
    // Arrange
    const roleName = uniqueName(`${NAME_PREFIX}-dup`);
    createdRoles.push(roleName);
    const body = { roleName, trustPolicy: LAMBDA_TRUST_POLICY };
    await sendJson('/api/iam/roles', 'POST', body);

    // Act
    const response = await sendJson('/api/iam/roles', 'POST', body);

    // Assert
    expect(response.status).toBe(409);
  });

  it('should version a policy and delete it while attached and versioned', async () => {
    // Arrange
    const policy = await createPolicy(uniqueName(`${NAME_PREFIX}-policy`));
    const groupName = uniqueName(`${NAME_PREFIX}-group`);
    createdGroups.push(groupName);
    await sendJson('/api/iam/groups', 'POST', { groupName, policyArns: [policy.arn] });

    // Act
    const versionResponse = await sendJson(`${policyPath(policy.arn)}/versions`, 'POST', {
      document: S3_POLICY,
    });

    // Assert
    expect(versionResponse.status).toBe(201);
    const { policy: detail } = await getJson<{ policy: PolicyDetail }>(policyPath(policy.arn));
    expect(detail).toMatchObject({ defaultVersionId: 'v2', attachmentCount: 1 });
    expect(JSON.parse(detail.document)).toEqual(JSON.parse(S3_POLICY));
    const { entities } = await getJson<{ entities: PolicyEntity[] }>(
      `${policyPath(policy.arn)}/entities`,
    );
    expect(entities).toEqual([expect.objectContaining({ name: groupName, type: 'Group' })]);

    const deleted = await sendJson(policyPath(policy.arn), 'DELETE');
    expect(deleted.status).toBe(204);
    expect((await app.request(policyPath(policy.arn))).status).toBe(404);
  });

  it('should give a user groups, policies and access keys, then delete everything', async () => {
    // Arrange
    const userName = uniqueName(`${NAME_PREFIX}-user`);
    const groupName = uniqueName(`${NAME_PREFIX}-group`);
    createdUsers.push(userName);
    createdGroups.push(groupName);
    const userPath = `/api/iam/users/${userName}`;
    const policy = await createPolicy(uniqueName(`${NAME_PREFIX}-user-policy`));
    await sendJson('/api/iam/groups', 'POST', { groupName, policyArns: [BASIC_EXECUTION_ARN] });

    // Act
    const created = await sendJson('/api/iam/users', 'POST', {
      userName,
      groupNames: [groupName],
      policyArns: [policy.arn],
    });
    const keyResponse = await sendJson(`${userPath}/access-keys`, 'POST', {
      description: 'CI pipeline',
    });
    const { accessKey } = (await keyResponse.json()) as { accessKey: CreatedAccessKey };
    const deactivated = await sendJson(
      `${userPath}/access-keys/${accessKey.accessKeyId}`,
      'PATCH',
      { status: 'Inactive' },
    );

    // Assert
    expect(created.status).toBe(201);
    expect(keyResponse.status).toBe(201);
    expect(accessKey.secretAccessKey).not.toBe('');
    expect(deactivated.status).toBe(204);
    const { accessKeys } = await getJson<{ accessKeys: AccessKeyDetail[] }>(
      `${userPath}/access-keys`,
    );
    expect(accessKeys).toEqual([
      expect.objectContaining({ status: 'Inactive', description: 'CI pipeline' }),
    ]);
    const { user } = await getJson<{ user: UserDetail }>(userPath);
    expect(user.groupNames).toEqual([groupName]);
    const { policies } = await getJson<{ policies: AttachedPolicy[] }>(`${userPath}/policies`);
    expect(policies.map((attached) => [attached.policyName, attached.viaGroupName])).toEqual([
      [policy.policyName, null],
      ['AWSLambdaBasicExecutionRole', groupName],
    ]);
    const { group } = await getJson<{ group: GroupSummary }>(`/api/iam/groups/${groupName}`);
    expect(group.userNames).toEqual([userName]);

    expect((await sendJson(userPath, 'DELETE')).status).toBe(204);
    expect((await app.request(userPath)).status).toBe(404);
  });

  it('should refuse to delete the user whose key Playground signs with', async () => {
    // Arrange
    const { users } = await getJson<{ users: UserSummary[] }>('/api/iam/users');
    expect(users.some((user) => user.userName === 'emulator')).toBe(true);

    // Act
    const response = await sendJson('/api/iam/users/emulator', 'DELETE');

    // Assert
    expect(response.status).toBe(409);
    // The signing identity rule answers before the access key check
    expect(await response.json()).toMatchObject({
      error: {
        code: 'ProtectedIdentityException',
        message: "Playground signs its requests as this user, so it can't change its permissions.",
      },
    });
    expect((await app.request('/api/iam/roles')).status).toBe(200);
  });

  it('should report the account counts and ship AWS managed policies', async () => {
    // Act
    const { summary } = await getJson<{ summary: AccountSummary }>('/api/iam/summary');
    const { policies } = await getJson<{ policies: PolicySummary[] }>('/api/iam/policies');

    // Assert
    expect(summary.users).toBeGreaterThanOrEqual(1);
    expect(policies.find((policy) => policy.arn === BASIC_EXECUTION_ARN)).toMatchObject({
      type: 'AWS managed',
      path: '/service-role/',
    });
  });
});
