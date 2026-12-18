import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callRoute, createTestLambdaContext } from '../lambda-test-context.js';
import { addPermission, removePermission, replacePermission } from './permissions-service.js';
import { createPermissionsRoutes } from './routes.js';

vi.mock('./permissions-service.js');

const FUNCTION_PATH = '/functions/my-function';
const context = createTestLambdaContext();
const routes = createPermissionsRoutes(context);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(addPermission).mockResolvedValue({ sid: 'sns-orders' } as never);
  vi.mocked(replacePermission).mockResolvedValue({ sid: 'sns-orders' } as never);
});

describe('Lambda resource-based policy routes', () => {
  const STATEMENTS_PATH = `${FUNCTION_PATH}/policy/statements`;
  const PERMISSION = {
    statementId: 'sns-orders',
    principal: 'sns.amazonaws.com',
    action: 'lambda:InvokeFunction',
    sourceArn: 'arn:aws:sns:us-east-1:000000000000:orders',
    sourceAccount: '000000000000',
  };

  it('should add a statement with 201 under "statement"', async () => {
    // Act
    const response = await callRoute(routes, STATEMENTS_PATH, 'POST', PERMISSION);

    // Assert
    expect(response).toEqual({ status: 201, body: { statement: { sid: 'sns-orders' } } });
    expect(addPermission).toHaveBeenCalledWith(context, 'my-function', PERMISSION);
  });

  it('should accept a statement ID of 100 characters', async () => {
    // Arrange
    const statementId = `${'a'.repeat(98)}-_`;

    // Act
    const response = await callRoute(routes, STATEMENTS_PATH, 'POST', {
      ...PERMISSION,
      statementId,
    });

    // Assert
    expect(response.status).toBe(201);
  });

  it.each([
    ['a statement ID with a space', { statementId: 'sns orders' }],
    ['a statement ID with a period', { statementId: 'sns.orders' }],
    ['a statement ID over 100 characters', { statementId: 'a'.repeat(101) }],
    ['an empty statement ID', { statementId: '' }],
    ['a principal with a space', { principal: 'sns amazonaws.com' }],
    ['another action', { action: 'lambda:GetFunction' }],
    ['a source ARN that is not an ARN', { sourceArn: 'orders' }],
    ['a source account that is not 12 digits', { sourceAccount: '1234' }],
  ])('should refuse %s', async (_case, overrides) => {
    // Act
    const response = await callRoute(routes, STATEMENTS_PATH, 'POST', {
      ...PERMISSION,
      ...overrides,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(addPermission).not.toHaveBeenCalled();
  });

  it('should replace a statement under the ID in the path', async () => {
    // Arrange
    const fields = { principal: '000000000000', action: 'lambda:InvokeFunction' };

    // Act
    const response = await callRoute(routes, `${STATEMENTS_PATH}/sns-orders`, 'PUT', fields);

    // Assert
    expect(response).toEqual({ status: 200, body: { statement: { sid: 'sns-orders' } } });
    expect(replacePermission).toHaveBeenCalledWith(context, 'my-function', 'sns-orders', fields);
  });

  it('should add and delete the statements of a version with ?qualifier=', async () => {
    // Act
    const added = await callRoute(routes, `${STATEMENTS_PATH}?qualifier=1`, 'POST', PERMISSION);
    const deleted = await callRoute(routes, `${STATEMENTS_PATH}/sns-orders?qualifier=1`, 'DELETE');

    // Assert
    expect([added.status, deleted.status]).toEqual([201, 204]);
    expect(addPermission).toHaveBeenCalledWith(context, 'my-function:1', PERMISSION);
    expect(removePermission).toHaveBeenCalledWith(context, 'my-function:1', 'sns-orders');
  });

  it('should refuse a qualifier that is not a version or an alias name', async () => {
    // Act
    const response = await callRoute(
      routes,
      `${STATEMENTS_PATH}?qualifier=1%2F2`,
      'POST',
      PERMISSION,
    );

    // Assert
    expect(response.status).toBe(400);
    expect(addPermission).not.toHaveBeenCalled();
  });
});
