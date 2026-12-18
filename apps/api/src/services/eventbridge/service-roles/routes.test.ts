import {
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  GetRoleCommand,
  IAMClient,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../eventbridge-test-context.js';
import { createEventBridgeRoutes } from '../routes.js';

const iamMock = mockClient(IAMClient);
const routes = createEventBridgeRoutes(createTestContext());

describe('DELETE /service-roles/:roleName', () => {
  beforeEach(() => {
    iamMock.reset();
  });

  it('should delete a role that Playground made, with its policy', async () => {
    // Arrange
    iamMock.on(GetRoleCommand).resolves({
      Role: {
        RoleName: 'scheduler-orders',
        Description: 'Lets EventBridge Scheduler reach the resources it was set up with',
        Path: '/',
        RoleId: 'AROA1',
        Arn: 'arn:aws:iam::000000000000:role/scheduler-orders',
        CreateDate: new Date(),
      },
    });

    // Act
    const response = await routes.request('/service-roles/scheduler-orders', { method: 'DELETE' });

    // Assert
    expect(response.status).toBe(204);
    expect(iamMock.commandCalls(DeleteRolePolicyCommand)[0]?.args[0].input).toEqual({
      RoleName: 'scheduler-orders',
      PolicyName: 'PlaygroundEventBridgePolicy',
    });
    expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(1);
  });

  it('should keep a role that Playground did not make', async () => {
    // Arrange
    iamMock.on(GetRoleCommand).resolves({
      Role: {
        RoleName: 'admin',
        Description: 'Administrators',
        Path: '/',
        RoleId: 'AROA2',
        Arn: 'arn:aws:iam::000000000000:role/admin',
        CreateDate: new Date(),
      },
    });

    // Act
    const response = await routes.request('/service-roles/admin', { method: 'DELETE' });

    // Assert
    expect(response.status).not.toBe(204);
    expect(iamMock.commandCalls(DeleteRolePolicyCommand)).toHaveLength(0);
    expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(0);
  });
});
