import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { PolicyEntity, PolicySummary, RoleDetail, UserDetail } from '../iam-mappers.js';

const app = liveApp();
const TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' },
  ],
});
const BOUNDARY_DOCUMENT = JSON.stringify({
  Version: '2012-10-17',
  Statement: [{ Effect: 'Allow', Action: 's3:*', Resource: '*' }],
});
const createdRoles: string[] = [];
const createdUsers: string[] = [];
const createdPolicies: string[] = [];

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/iam${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function read<T>(path: string): Promise<T> {
  const response = await send(path);
  expect(response.status).toBe(200);
  return (await response.json()) as T;
}

function policyPath(policyArn: string, suffix = ''): string {
  return `/policies/${encodeURIComponent(policyArn)}${suffix}`;
}

async function createBoundaryPolicy(): Promise<string> {
  const response = await send('/policies', 'POST', {
    policyName: uniqueName('lc-iam-boundary'),
    document: BOUNDARY_DOCUMENT,
  });
  expect(response.status).toBe(201);
  const { policy } = (await response.json()) as { policy: PolicySummary };
  createdPolicies.push(policy.arn);
  return policy.arn;
}

async function createRole(body: Record<string, unknown> = {}): Promise<string> {
  const roleName = uniqueName('lc-iam-bounded-role');
  const response = await send('/roles', 'POST', { roleName, trustPolicy: TRUST_POLICY, ...body });
  expect(response.status).toBe(201);
  createdRoles.push(roleName);
  return roleName;
}

afterAll(async () => {
  for (const roleName of createdRoles) await send(`/roles/${roleName}`, 'DELETE');
  for (const userName of createdUsers) await send(`/users/${userName}`, 'DELETE');
  for (const policyArn of createdPolicies) await send(policyPath(policyArn), 'DELETE');
});

describeLive('IAM permissions boundaries, role summary and sessions (live emulator)', () => {
  it('should create a role and a user with a permissions boundary and list them apart', async () => {
    // Arrange
    const boundaryArn = await createBoundaryPolicy();
    const userName = uniqueName('lc-iam-bounded-user');

    // Act
    const roleName = await createRole({ permissionsBoundaryArn: boundaryArn });
    const userResponse = await send('/users', 'POST', {
      userName,
      permissionsBoundaryArn: boundaryArn,
    });
    createdUsers.push(userName);

    // Assert
    expect(userResponse.status).toBe(201);
    const { role } = await read<{ role: RoleDetail }>(`/roles/${roleName}`);
    const { user } = await read<{ user: UserDetail }>(`/users/${userName}`);
    expect(role.permissionsBoundaryArn).toBe(boundaryArn);
    expect(user.permissionsBoundaryArn).toBe(boundaryArn);
    const bounded = await read<{ entities: PolicyEntity[] }>(
      policyPath(boundaryArn, '/entities?usage=PermissionsBoundary'),
    );
    expect(bounded.entities.map((entity) => entity.name).sort()).toEqual(
      [roleName, userName].sort(),
    );
    const attached = await read<{ entities: PolicyEntity[] }>(policyPath(boundaryArn, '/entities'));
    expect(attached.entities).toEqual([]);
  });

  it('should set and remove a role permissions boundary', async () => {
    // Arrange
    const boundaryArn = await createBoundaryPolicy();
    const roleName = await createRole();

    // Act
    const setResponse = await send(`/roles/${roleName}/permissions-boundary`, 'PUT', {
      policyArn: boundaryArn,
    });
    const afterSet = await read<{ role: RoleDetail }>(`/roles/${roleName}`);
    const removeResponse = await send(`/roles/${roleName}/permissions-boundary`, 'DELETE');
    const afterRemove = await read<{ role: RoleDetail }>(`/roles/${roleName}`);

    // Assert
    expect(setResponse.status).toBe(204);
    expect(afterSet.role.permissionsBoundaryArn).toBe(boundaryArn);
    expect(removeResponse.status).toBe(204);
    expect(afterRemove.role.permissionsBoundaryArn).toBeNull();
  });

  it('should answer 404 for a boundary policy that does not exist', async () => {
    // Arrange
    const roleName = await createRole();

    // Act
    const response = await send(`/roles/${roleName}/permissions-boundary`, 'PUT', {
      policyArn: `arn:aws:iam::000000000000:policy/${uniqueName('lc-iam-missing')}`,
    });

    // Assert
    expect(response.status).toBe(404);
  });

  it('should delete a policy that is still a permissions boundary', async () => {
    // Arrange
    const boundaryArn = await createBoundaryPolicy();
    const userName = uniqueName('lc-iam-bounded-user');
    await send('/users', 'POST', { userName, permissionsBoundaryArn: boundaryArn });
    createdUsers.push(userName);

    // Act
    const response = await send(policyPath(boundaryArn), 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    const { user } = await read<{ user: UserDetail }>(`/users/${userName}`);
    expect(user.permissionsBoundaryArn).toBeNull();
  });

  it('should edit and clear a role description and change its maximum session', async () => {
    // Arrange
    const roleName = await createRole({ description: 'First description' });

    // Act
    const editResponse = await send(`/roles/${roleName}`, 'PATCH', {
      description: 'Second description',
      maxSessionDuration: 7200,
    });
    const edited = await read<{ role: RoleDetail }>(`/roles/${roleName}`);
    await send(`/roles/${roleName}`, 'PATCH', { description: '' });
    const cleared = await read<{ role: RoleDetail }>(`/roles/${roleName}`);

    // Assert
    expect(editResponse.status).toBe(204);
    expect(edited.role.description).toBe('Second description');
    expect(edited.role.maxSessionDuration).toBe(7200);
    expect(cleared.role.description).toBeNull();
    expect(cleared.role.maxSessionDuration).toBe(7200);
  });

  it('should revoke a role sessions with an inline policy', async () => {
    // Arrange
    const roleName = await createRole();

    // Act
    const response = await send(`/roles/${roleName}/revoke-sessions`, 'POST');

    // Assert
    expect(response.status).toBe(204);
    const { policy } = await read<{ policy: { document: string } }>(
      `/roles/${roleName}/inline-policies/AWSRevokeOlderSessions`,
    );
    expect(policy.document).toContain('aws:TokenIssueTime');
  });
});
