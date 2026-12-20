import { describe, expect, it, vi } from 'vitest';
import { createRouteTestApp, sendJson } from '../dynamodb-route-test-utils.js';
import type { PartiqlService } from './partiql-service.js';
import { createPartiqlRoutes } from './routes.js';

function createTestApp() {
  const service = {
    executeStatement: vi.fn().mockResolvedValue({ items: [], nextToken: null }),
  } as unknown as PartiqlService;
  return { app: createRouteTestApp(createPartiqlRoutes(service)), service };
}

describe('PartiQL routes', () => {
  it('should run a statement with its parameters', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/partiql', {
      statement: '  SELECT * FROM "orders" WHERE pk = ?  ',
      parameters: [{ S: 'a' }],
    });

    // Assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ result: { items: [], nextToken: null } });
    expect(service.executeStatement).toHaveBeenCalledWith({
      statement: 'SELECT * FROM "orders" WHERE pk = ?',
      parameters: [{ S: 'a' }],
    });
  });

  it.each([
    ['an empty statement', { statement: '   ' }],
    ['a parameter that is not DynamoDB JSON', { statement: 'SELECT 1', parameters: [{ X: 1 }] }],
  ])('should reject %s', async (_case, body) => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/partiql', body);

    // Assert
    expect(response.status).toBe(400);
    expect(service.executeStatement).not.toHaveBeenCalled();
  });
});
