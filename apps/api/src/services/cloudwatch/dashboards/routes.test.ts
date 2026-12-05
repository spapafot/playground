import { describe, expect, it, vi } from 'vitest';
import type { DashboardsService } from './dashboards-service.js';
import { createDashboardsRoutes } from './routes.js';

const HTTP_NO_CONTENT = 204;

function createApp() {
  const service = {
    listDashboards: vi.fn().mockResolvedValue([{ name: 'orders' }]),
    getDashboard: vi.fn().mockResolvedValue({ name: 'orders', arn: 'arn', body: '{}' }),
    createDashboard: vi.fn().mockResolvedValue({ name: 'orders', arn: 'arn', body: '{}' }),
    saveDashboard: vi.fn().mockResolvedValue([]),
    deleteDashboard: vi.fn().mockResolvedValue(undefined),
  };
  return { service, routes: createDashboardsRoutes(service as unknown as DashboardsService) };
}

function send(
  routes: ReturnType<typeof createDashboardsRoutes>,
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

describe('CloudWatch dashboards routes', () => {
  it('should list dashboards under a plural key', async () => {
    const { routes } = createApp();

    const response = await send(routes, '/dashboards', 'GET');

    expect(await response.json()).toEqual({ dashboards: [{ name: 'orders' }] });
  });

  it('should create a dashboard with tags and answer 201', async () => {
    const { routes, service } = createApp();

    const response = await send(routes, '/dashboards', 'POST', {
      name: 'orders_2026-11',
      tags: { team: 'orders' },
    });

    expect(response.status).toBe(201);
    expect(service.createDashboard).toHaveBeenCalledWith({
      name: 'orders_2026-11',
      tags: { team: 'orders' },
    });
  });

  it.each(['orders dashboard', 'orders.v2', ''])('should reject the name "%s"', async (name) => {
    const { routes, service } = createApp();

    const response = await send(routes, '/dashboards', 'POST', { name });

    expect(response.status).toBe(400);
    expect(service.createDashboard).not.toHaveBeenCalled();
  });

  it('should read, save and delete a dashboard', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const detail = await send(routes, '/dashboards/orders', 'GET');
    const saved = await send(routes, '/dashboards/orders', 'PUT', { body: '{"widgets":[]}' });
    const deleted = await send(routes, '/dashboards/orders', 'DELETE');

    // Assert
    expect(await detail.json()).toEqual({ dashboard: { name: 'orders', arn: 'arn', body: '{}' } });
    expect(await saved.json()).toEqual({ validationMessages: [] });
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(service.saveDashboard).toHaveBeenCalledWith('orders', '{"widgets":[]}');
    expect(service.deleteDashboard).toHaveBeenCalledWith('orders');
  });
});
