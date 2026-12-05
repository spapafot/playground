import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import { toApiError } from '../../emulator/errors.js';
import { DynamodbRequestError } from './dynamodb-errors.js';
import type { DynamodbService } from './dynamodb-service.js';
import { createDynamodbRoutes } from './routes.js';

function createTestApp(overrides: Partial<DynamodbService> = {}) {
  const service = {
    createTable: vi.fn().mockResolvedValue(undefined),
    updateTable: vi.fn().mockResolvedValue(undefined),
    scan: vi.fn().mockResolvedValue({ items: [], nextToken: null, count: 0, scannedCount: 0 }),
    putItem: vi.fn().mockResolvedValue(undefined),
    deleteItems: vi.fn().mockResolvedValue(1),
    ...overrides,
  } as unknown as DynamodbService;
  const app = new Hono().route('/', createDynamodbRoutes(service));
  // Same mapping as the real app, so service errors reach the client with their status
  app.onError((error, context) => {
    const apiError = toApiError(error);
    return context.json(
      { error: { code: apiError.code, message: apiError.message } },
      apiError.status,
    );
  });
  return { app, service };
}

function sendJson(app: Hono, method: string, path: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('DynamoDB routes', () => {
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

  it('should reject an update that changes nothing', async () => {
    // Arrange
    const { app } = createTestApp();

    // Act
    const response = await sendJson(app, 'PATCH', '/tables/orders', {});

    // Assert
    expect(response.status).toBe(400);
  });

  it('should default the scan page size to 50', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/tables/orders/scan', {});

    // Assert
    expect(response.status).toBe(200);
    expect(service.scan).toHaveBeenCalledWith('orders', { filters: [], limit: 50 });
  });

  it('should reject a filter with an unknown condition', async () => {
    // Arrange
    const { app } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/tables/orders/scan', {
      filters: [{ attributeName: 'a', condition: 'LIKE', type: 'S', value: 'x' }],
    });

    // Assert
    expect(response.status).toBe(400);
  });

  it('should reject an item with an invalid attribute value', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'PUT', '/tables/orders/items', {
      item: { pk: { S: 'a' }, count: { N: 'ten' } },
      mode: 'create',
    });

    // Assert
    expect(response.status).toBe(400);
    expect(service.putItem).not.toHaveBeenCalled();
  });

  it('should pass a 409 from the service through to the client', async () => {
    // Arrange
    const conflict = new DynamodbRequestError('ConditionalCheckFailedException', 'Exists.', 409);
    const { app } = createTestApp({ putItem: vi.fn().mockRejectedValue(conflict) });

    // Act
    const response = await sendJson(app, 'PUT', '/tables/orders/items', {
      item: { pk: { S: 'a' } },
      mode: 'create',
    });

    // Assert
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: { code: 'ConditionalCheckFailedException', message: 'Exists.' },
    });
  });

  it('should reject deleting more than 100 keys at once', async () => {
    // Arrange
    const { app } = createTestApp();
    const keys = Array.from({ length: 101 }, (_, index) => ({ pk: { S: String(index) } }));

    // Act
    const response = await sendJson(app, 'POST', '/tables/orders/items/delete', { keys });

    // Assert
    expect(response.status).toBe(400);
  });
});
