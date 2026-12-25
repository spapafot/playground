import { describe, expect, it, vi } from 'vitest';
import type { IamService } from './iam-service.js';
import { createTestIamContext } from './iam-test-context.js';
import { createIamRoutes } from './routes.js';

const HTTP_NO_CONTENT = 204;
const POLICY_ARN = 'arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole';
const TRUST_POLICY = '{"Version":"2012-10-17","Statement":[]}';

function createServiceStub() {
  return {
    listRoles: vi.fn().mockResolvedValue([{ roleName: 'lambda-role' }]),
    createRole: vi.fn().mockResolvedValue({ roleName: 'lambda-role' }),
    getPolicy: vi.fn().mockResolvedValue({ arn: POLICY_ARN }),
    detachPolicy: vi.fn().mockResolvedValue(undefined),
    listPrincipalPolicies: vi.fn().mockResolvedValue([]),
    listUserPolicies: vi.fn().mockResolvedValue([]),
    putInlinePolicy: vi.fn().mockResolvedValue(undefined),
    updateAccessKeyStatus: vi.fn().mockResolvedValue(undefined),
    createPolicyVersion: vi.fn().mockResolvedValue({ versionId: 'v2' }),
    removeUserFromGroup: vi.fn().mockResolvedValue(undefined),
    listPolicyEntities: vi.fn().mockResolvedValue([]),
    revokeSessions: vi.fn().mockResolvedValue(undefined),
    updateGroup: vi.fn().mockResolvedValue(undefined),
  };
}

function createApp() {
  const service = createServiceStub();
  return {
    service,
    routes: createIamRoutes(service as unknown as IamService, createTestIamContext()),
  };
}

async function call(
  routes: ReturnType<typeof createIamRoutes>,
  path: string,
  method = 'GET',
  body?: unknown,
) {
  const response = await routes.request(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseBody = response.status === HTTP_NO_CONTENT ? null : await response.json();
  return { status: response.status, body: responseBody };
}

describe('IAM routes', () => {
  it('should list roles under "roles", as other services rely on', async () => {
    // Arrange
    const { routes } = createApp();

    // Act
    const response = await call(routes, '/roles');

    // Assert
    expect(response).toEqual({ status: 200, body: { roles: [{ roleName: 'lambda-role' }] } });
  });

  describe('POST /roles', () => {
    it('should answer 201 with the created role', async () => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      const response = await call(routes, '/roles', 'POST', {
        roleName: 'lambda-role',
        trustPolicy: TRUST_POLICY,
        policyArns: [POLICY_ARN],
      });

      // Assert
      expect(response).toEqual({ status: 201, body: { role: { roleName: 'lambda-role' } } });
      expect(service.createRole).toHaveBeenCalledWith({
        roleName: 'lambda-role',
        trustPolicy: TRUST_POLICY,
        policyArns: [POLICY_ARN],
      });
    });

    it.each([
      ['a name with spaces', { roleName: 'my role', trustPolicy: TRUST_POLICY }],
      ['a name over 64 characters', { roleName: 'r'.repeat(65), trustPolicy: TRUST_POLICY }],
      ['a trust policy that is not JSON', { roleName: 'r', trustPolicy: '{' }],
      ['a session under one hour', { roleName: 'r', trustPolicy: '{}', maxSessionDuration: 60 }],
      ['a tag key starting empty', { roleName: 'r', trustPolicy: '{}', tags: { '': 'x' } }],
    ])('should answer 400 for %s', async (_case, body) => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      const response = await call(routes, '/roles', 'POST', body);

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
      expect(service.createRole).not.toHaveBeenCalled();
    });
  });

  it('should decode a policy ARN with slashes from the path', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await call(routes, `/policies/${encodeURIComponent(POLICY_ARN)}`);

    // Assert
    expect(response.status).toBe(200);
    expect(service.getPolicy).toHaveBeenCalledWith(POLICY_ARN);
  });

  it('should list the entities a policy bounds when asked for boundary usage', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await call(
      routes,
      `/policies/${encodeURIComponent(POLICY_ARN)}/entities?usage=PermissionsBoundary`,
    );

    // Assert
    expect(response.status).toBe(200);
    expect(service.listPolicyEntities).toHaveBeenCalledWith(POLICY_ARN, 'PermissionsBoundary');
  });

  it('should list the entities a policy is attached to by default', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    await call(routes, `/policies/${encodeURIComponent(POLICY_ARN)}/entities`);

    // Assert
    expect(service.listPolicyEntities).toHaveBeenCalledWith(POLICY_ARN, 'PermissionsPolicy');
  });

  it('should rename a group', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await call(routes, '/groups/readers', 'PATCH', { newGroupName: 'auditors' });

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect(service.updateGroup).toHaveBeenCalledWith('readers', { newGroupName: 'auditors' });
  });

  it('should refuse a group update that changes nothing', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await call(routes, '/groups/readers', 'PATCH', {});

    // Assert
    expect(response.status).toBe(400);
    expect(service.updateGroup).not.toHaveBeenCalled();
  });

  it('should revoke a role sessions', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await call(routes, '/roles/lambda-role/revoke-sessions', 'POST');

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect(service.revokeSessions).toHaveBeenCalledWith('lambda-role');
  });

  it('should detach a managed policy from a role by its encoded ARN', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await call(
      routes,
      `/roles/lambda-role/policies/${encodeURIComponent(POLICY_ARN)}`,
      'DELETE',
    );

    // Assert
    expect(response.status).toBe(204);
    expect(service.detachPolicy).toHaveBeenCalledWith('role', 'lambda-role', POLICY_ARN);
  });

  it('should list a user policies with the ones inherited from groups', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    await call(routes, '/users/developer/policies');
    await call(routes, '/groups/readers/policies');

    // Assert
    expect(service.listUserPolicies).toHaveBeenCalledWith('developer');
    expect(service.listPrincipalPolicies).toHaveBeenCalledWith('group', 'readers');
  });

  it('should refuse an inline policy name IAM does not allow', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await call(routes, '/roles/lambda-role/inline-policies/bad%20name', 'PUT', {
      document: TRUST_POLICY,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(service.putInlinePolicy).not.toHaveBeenCalled();
  });

  it('should only accept Active or Inactive as an access key status', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const rejected = await call(routes, '/users/developer/access-keys/KEY', 'PATCH', {
      status: 'Disabled',
    });
    const accepted = await call(routes, '/users/developer/access-keys/KEY', 'PATCH', {
      status: 'Inactive',
    });

    // Assert
    expect(rejected.status).toBe(400);
    expect(accepted.status).toBe(204);
    expect(service.updateAccessKeyStatus).toHaveBeenCalledWith('developer', 'KEY', 'Inactive');
  });

  it('should make a new policy version the default unless told otherwise', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await call(
      routes,
      `/policies/${encodeURIComponent(POLICY_ARN)}/versions`,
      'POST',
      { document: TRUST_POLICY },
    );

    // Assert
    expect(response).toEqual({ status: 201, body: { version: { versionId: 'v2' } } });
    expect(service.createPolicyVersion).toHaveBeenCalledWith(POLICY_ARN, {
      document: TRUST_POLICY,
      setAsDefault: true,
    });
  });

  it('should remove a member from a group with the user and group in the right order', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    await call(routes, '/groups/readers/users/developer', 'DELETE');

    // Assert
    expect(service.removeUserFromGroup).toHaveBeenCalledWith('developer', 'readers');
  });
});
