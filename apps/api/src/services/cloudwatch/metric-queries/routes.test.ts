import { describe, expect, it, vi } from 'vitest';
import type { MetricQueriesService } from './metric-queries-service.js';
import { createMetricQueriesRoutes } from './routes.js';

const QUERY_ID = '05728d1e-ab40-4f52-ab26-07061c754d91';
const query = { id: QUERY_ID, path: 'team/latency', type: 'SQL', expression: 'SELECT 1' };

function createApp() {
  const service = {
    listQueries: vi.fn().mockResolvedValue([{ id: QUERY_ID, path: 'team/latency' }]),
    getQuery: vi.fn().mockResolvedValue(query),
    createQuery: vi.fn().mockResolvedValue(query),
    updateQuery: vi.fn().mockResolvedValue(query),
    deleteQuery: vi.fn().mockResolvedValue(undefined),
  };
  return { service, routes: createMetricQueriesRoutes(service as unknown as MetricQueriesService) };
}

function send(
  routes: ReturnType<typeof createMetricQueriesRoutes>,
  path: string,
  method: string,
  body?: unknown,
) {
  return routes.request(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe('metric query routes', () => {
  it('should list the saved queries under a plural key', async () => {
    // Arrange
    const { routes } = createApp();

    // Act
    const response = await send(routes, '/metric-queries', 'GET');

    // Assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ queries: [{ id: QUERY_ID, path: 'team/latency' }] });
  });

  it('should create a query with a trimmed path and answer 201', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await send(routes, '/metric-queries', 'POST', {
      path: ' team/latency ',
      expression: 'SELECT 1',
      type: 'SQL',
    });

    // Assert
    expect(response.status).toBe(201);
    expect(service.createQuery).toHaveBeenCalledWith({
      path: 'team/latency',
      expression: 'SELECT 1',
      type: 'SQL',
    });
  });

  it.each([
    ['a path that starts with a slash', { path: '/team' }],
    ['a path with an empty folder', { path: 'team//a' }],
    ['an empty query', { expression: ' ' }],
    ['an unknown language', { type: 'PPL' }],
  ])('should reject %s', async (_case, change) => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await send(routes, '/metric-queries', 'POST', {
      path: 'team/latency',
      expression: 'SELECT 1',
      type: 'SQL',
      ...change,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(service.createQuery).not.toHaveBeenCalled();
  });

  it('should update and delete a query by id', async () => {
    // Arrange
    const { routes, service } = createApp();
    const body = { path: 'team/renamed', expression: 'm1', type: 'METRIC_MATH' };

    // Act
    const loaded = { ...body, path: 'team/latency' };
    const updated = await send(routes, `/metric-queries/${QUERY_ID}`, 'PUT', { ...body, loaded });
    const deleted = await send(routes, `/metric-queries/${QUERY_ID}`, 'DELETE');

    // Assert
    expect(updated.status).toBe(200);
    expect(service.updateQuery).toHaveBeenCalledWith(QUERY_ID, body, loaded);
    expect(deleted.status).toBe(204);
    expect(service.deleteQuery).toHaveBeenCalledWith(QUERY_ID);
  });
});
