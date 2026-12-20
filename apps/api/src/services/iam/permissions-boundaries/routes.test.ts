import {
  DeleteRolePermissionsBoundaryCommand,
  DeleteUserPermissionsBoundaryCommand,
  IAMClient,
  PutRolePermissionsBoundaryCommand,
  PutUserPermissionsBoundaryCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  callRoute,
  createTestIamContext,
  iamError,
  mockSigningIdentity,
  withApiErrors,
} from '../iam-test-context.js';
import { createPermissionsBoundaryRoutes } from './routes.js';

const iamMock = mockClient(IAMClient);
const POLICY_ARN = 'arn:aws:iam::000000000000:policy/boundary';

function routes() {
  return withApiErrors(createPermissionsBoundaryRoutes(createTestIamContext()));
}

mockSigningIdentity();

beforeEach(() => {
  iamMock.reset();
});

describe('IAM permissions boundary routes', () => {
  it('should set a role permissions boundary', async () => {
    // Arrange
    iamMock.on(PutRolePermissionsBoundaryCommand).resolves({});

    // Act
    const response = await callRoute(routes(), '/roles/app/permissions-boundary', 'PUT', {
      policyArn: POLICY_ARN,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(iamMock.commandCalls(PutRolePermissionsBoundaryCommand)[0]?.args[0].input).toEqual({
      RoleName: 'app',
      PermissionsBoundary: POLICY_ARN,
    });
  });

  it('should remove a user permissions boundary', async () => {
    // Arrange
    iamMock.on(DeleteUserPermissionsBoundaryCommand).resolves({});

    // Act
    const response = await callRoute(routes(), '/users/alice/permissions-boundary', 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(iamMock.commandCalls(DeleteUserPermissionsBoundaryCommand)[0]?.args[0].input).toEqual({
      UserName: 'alice',
    });
    expect(iamMock.commandCalls(DeleteRolePermissionsBoundaryCommand)).toHaveLength(0);
  });

  it('should refuse a value that is not a policy ARN', async () => {
    // Act
    const response = await callRoute(routes(), '/users/alice/permissions-boundary', 'PUT', {
      policyArn: 'boundary',
    });

    // Assert
    expect(response.status).toBe(400);
    expect(iamMock.commandCalls(PutUserPermissionsBoundaryCommand)).toHaveLength(0);
  });

  it('should answer 404 when the policy does not exist', async () => {
    // Arrange
    iamMock
      .on(PutRolePermissionsBoundaryCommand)
      .rejects(iamError('NoSuchEntityException', 404, 'Policy not found'));

    // Act
    const response = await callRoute(routes(), '/roles/app/permissions-boundary', 'PUT', {
      policyArn: POLICY_ARN,
    });

    // Assert
    expect(response.status).toBe(404);
  });
});
