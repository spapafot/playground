import { describe, expect, it, vi } from 'vitest';
import { createRouteTestApp, sendJson } from '../dynamodb-route-test-utils.js';
import type { PoliciesService } from './policies-service.js';
import { createPoliciesRoutes } from './routes.js';

const POLICY = '{"Version":"2012-10-17","Statement":[]}';

function createTestApp() {
  const service = {
    getPolicy: vi.fn().mockResolvedValue({ policy: POLICY, revisionId: '1' }),
    putPolicy: vi.fn().mockResolvedValue(undefined),
    deletePolicy: vi.fn().mockResolvedValue(undefined),
  } as unknown as PoliciesService;
  return { app: createRouteTestApp(createPoliciesRoutes(service)), service };
}

describe('Policies routes', () => {
  it("should return the table's policy", async () => {
    // Arrange
    const { app } = createTestApp();

    // Act
    const response = await app.request('/tables/orders/policy');

    // Assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ policy: POLICY, revisionId: '1' });
  });

  it.each([
    ['text that is not JSON', '{nope'],
    ['a JSON array', '[]'],
    ['a policy over 20 KB', JSON.stringify({ Statement: 'x'.repeat(21 * 1024) })],
  ])('should reject %s', async (_case, policy) => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'PUT', '/tables/orders/policy', { policy });

    // Assert
    expect(response.status).toBe(400);
    expect(service.putPolicy).not.toHaveBeenCalled();
  });

  it('should save and delete a policy', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const loaded = { policy: null, revisionId: null };
    const saved = await sendJson(app, 'PUT', '/tables/orders/policy', { policy: POLICY, loaded });
    const deleted = await app.request('/tables/orders/policy', { method: 'DELETE' });

    // Assert
    expect(saved.status).toBe(204);
    expect(deleted.status).toBe(204);
    expect(service.putPolicy).toHaveBeenCalledWith('orders', POLICY, loaded);
    expect(service.deletePolicy).toHaveBeenCalledWith('orders');
  });
});
