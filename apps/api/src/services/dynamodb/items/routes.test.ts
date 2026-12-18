import { describe, expect, it, vi } from 'vitest';
import { DynamodbRequestError } from '../dynamodb-errors.js';
import { createRouteTestApp, sendJson } from '../dynamodb-route-test-utils.js';
import type { ItemsService } from './items-service.js';
import { createItemsRoutes } from './routes.js';

function createTestApp(overrides: Partial<ItemsService> = {}) {
  const service = {
    scan: vi.fn().mockResolvedValue({ items: [], nextToken: null, count: 0, scannedCount: 0 }),
    putItem: vi.fn().mockResolvedValue(undefined),
    deleteItems: vi.fn().mockResolvedValue(1),
    searchVectors: vi.fn().mockResolvedValue([]),
    ...overrides,
  } as unknown as ItemsService;
  return { app: createRouteTestApp(createItemsRoutes(service)), service };
}

describe('Items routes', () => {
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

  it('should search a vector index with ten results by default', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/tables/orders/vector-search', {
      indexName: 'by-embedding',
      vector: [1, 0.5, -2],
    });

    // Assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ results: [] });
    expect(service.searchVectors).toHaveBeenCalledWith('orders', {
      indexName: 'by-embedding',
      vector: [1, 0.5, -2],
      topK: 10,
    });
  });

  it('should reject an empty search vector', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/tables/orders/vector-search', {
      indexName: 'by-embedding',
      vector: [],
    });

    // Assert
    expect(response.status).toBe(400);
    expect(service.searchVectors).not.toHaveBeenCalled();
  });
});
