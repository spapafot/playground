import { describe, expect, it, vi } from 'vitest';
import { createRouteTestApp, sendJson } from '../dynamodb-route-test-utils.js';
import type { IndexesService } from './indexes-service.js';
import { createIndexesRoutes } from './routes.js';

function createTestApp() {
  const service = {
    createGlobalIndex: vi.fn().mockResolvedValue(undefined),
    deleteGlobalIndex: vi.fn().mockResolvedValue(undefined),
    createVectorIndex: vi.fn().mockResolvedValue(undefined),
    deleteVectorIndex: vi.fn().mockResolvedValue(undefined),
  } as unknown as IndexesService;
  return { app: createRouteTestApp(createIndexesRoutes(service)), service };
}

describe('Indexes routes', () => {
  it('should create a global index with the projection defaults', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/tables/orders/indexes', {
      name: 'by-status',
      partitionKey: { name: 'status', type: 'S' },
    });

    // Assert
    expect(response.status).toBe(201);
    expect(service.createGlobalIndex).toHaveBeenCalledWith('orders', {
      name: 'by-status',
      partitionKey: { name: 'status', type: 'S' },
      projectionType: 'ALL',
      nonKeyAttributes: [],
    });
  });

  it('should reject an index name shorter than three characters', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/tables/orders/indexes', {
      name: 'ab',
      partitionKey: { name: 'status', type: 'S' },
    });

    // Assert
    expect(response.status).toBe(400);
    expect(service.createGlobalIndex).not.toHaveBeenCalled();
  });

  it('should delete a global index', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await app.request('/tables/orders/indexes/by-status', { method: 'DELETE' });

    // Assert
    expect(response.status).toBe(204);
    expect(service.deleteGlobalIndex).toHaveBeenCalledWith('orders', 'by-status');
  });

  it.each([0, 4097])('should reject a vector index with %i dimensions', async (dimensions) => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/tables/orders/vector-indexes', {
      name: 'by-embedding',
      vectorAttribute: 'embedding',
      dimensions,
      distanceFunction: 'COSINE',
    });

    // Assert
    expect(response.status).toBe(400);
    expect(service.createVectorIndex).not.toHaveBeenCalled();
  });

  it('should create a vector index', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/tables/orders/vector-indexes', {
      name: 'by-embedding',
      vectorAttribute: 'embedding',
      dimensions: 3,
      distanceFunction: 'EUCLIDEAN',
      projectionType: 'KEYS_ONLY',
    });

    // Assert
    expect(response.status).toBe(201);
    expect(service.createVectorIndex).toHaveBeenCalledWith('orders', {
      name: 'by-embedding',
      vectorAttribute: 'embedding',
      dimensions: 3,
      distanceFunction: 'EUCLIDEAN',
      projectionType: 'KEYS_ONLY',
      nonKeyAttributes: [],
    });
  });
});
