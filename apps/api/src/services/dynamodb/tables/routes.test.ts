import { describe, expect, it, vi } from 'vitest';
import { createRouteTestApp, sendJson } from '../dynamodb-route-test-utils.js';
import { createTablesRoutes } from './routes.js';
import type { TablesService } from './tables-service.js';

function createTestApp(overrides: Partial<TablesService> = {}) {
  const service = {
    createTable: vi.fn().mockResolvedValue(undefined),
    updateTable: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  } as unknown as TablesService;
  return { app: createRouteTestApp(createTablesRoutes(service)), service };
}

describe('Tables routes', () => {
  it('should create an on-demand table with the defaults filled in', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/tables', {
      name: 'orders',
      partitionKey: { name: 'pk', type: 'S' },
    });

    // Assert
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ name: 'orders' });
    expect(service.createTable).toHaveBeenCalledWith({
      name: 'orders',
      partitionKey: { name: 'pk', type: 'S' },
      billingMode: 'PAY_PER_REQUEST',
      tableClass: 'STANDARD',
      deletionProtection: false,
      tags: {},
      globalIndexes: [],
      localIndexes: [],
      encryption: { type: 'AWS_OWNED' },
    });
  });

  it.each([
    ['a name that is too short', { name: 'ab', partitionKey: { name: 'pk', type: 'S' } }],
    ['a name with spaces', { name: 'my table', partitionKey: { name: 'pk', type: 'S' } }],
    ['an unknown key type', { name: 'orders', partitionKey: { name: 'pk', type: 'BOOL' } }],
    [
      'provisioned capacity without units',
      { name: 'orders', partitionKey: { name: 'pk', type: 'S' }, billingMode: 'PROVISIONED' },
    ],
    [
      'a sort key named like the partition key',
      {
        name: 'orders',
        partitionKey: { name: 'pk', type: 'S' },
        sortKey: { name: 'pk', type: 'N' },
      },
    ],
    [
      'a customer managed key without the key',
      {
        name: 'orders',
        partitionKey: { name: 'pk', type: 'S' },
        encryption: { type: 'CUSTOMER_MANAGED' },
      },
    ],
    [
      'two indexes with the same name',
      {
        name: 'orders',
        partitionKey: { name: 'pk', type: 'S' },
        sortKey: { name: 'sk', type: 'S' },
        globalIndexes: [
          { name: 'idx', partitionKey: { name: 'a', type: 'S' }, projectionType: 'ALL' },
        ],
        localIndexes: [{ name: 'idx', sortKey: { name: 'b', type: 'S' }, projectionType: 'ALL' }],
      },
    ],
    [
      'an INCLUDE projection without attributes',
      {
        name: 'orders',
        partitionKey: { name: 'pk', type: 'S' },
        globalIndexes: [
          { name: 'idx', partitionKey: { name: 'a', type: 'S' }, projectionType: 'INCLUDE' },
        ],
      },
    ],
    [
      'a resource policy that is not JSON',
      { name: 'orders', partitionKey: { name: 'pk', type: 'S' }, resourcePolicy: '{nope' },
    ],
  ])('should reject creating a table with %s', async (_description, body) => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/tables', body);

    // Assert
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    expect(service.createTable).not.toHaveBeenCalled();
  });

  it('should reject turning on a stream without a view type', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'PATCH', '/tables/orders', { stream: { enabled: true } });

    // Assert
    expect(response.status).toBe(400);
    expect(service.updateTable).not.toHaveBeenCalled();
  });

  it('should reject an update that changes nothing', async () => {
    // Arrange
    const { app } = createTestApp();

    // Act
    const response = await sendJson(app, 'PATCH', '/tables/orders', {});

    // Assert
    expect(response.status).toBe(400);
  });
});
