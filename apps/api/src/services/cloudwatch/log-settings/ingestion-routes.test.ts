import { describe, expect, it, vi } from 'vitest';
import { createIngestionRoutes } from './ingestion-routes.js';
import type { IngestionService } from './ingestion-service.js';

const GROUP_PATH = `/log-groups/${encodeURIComponent('/aws/lambda/orders')}`;

function createApp() {
  const service = {
    setBearerTokenAuthentication: vi.fn().mockResolvedValue(undefined),
    listSyslogConfigurations: vi.fn().mockResolvedValue([]),
    addSyslogConfiguration: vi.fn().mockResolvedValue(undefined),
    removeSyslogConfiguration: vi.fn().mockResolvedValue(undefined),
    listVpcEndpoints: vi.fn().mockResolvedValue([]),
  };
  return { service, routes: createIngestionRoutes(service as unknown as IngestionService) };
}

function send(
  routes: ReturnType<typeof createIngestionRoutes>,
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

describe('ingestion routes', () => {
  it('should set bearer token authentication from the body', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await send(routes, `${GROUP_PATH}/bearer-token-authentication`, 'PUT', {
      enabled: false,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(service.setBearerTokenAuthentication).toHaveBeenCalledWith('/aws/lambda/orders', false);
  });

  it('should refuse an endpoint id CloudWatch Logs would refuse', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await send(routes, `${GROUP_PATH}/syslog-configurations`, 'POST', {
      vpcEndpointId: 'endpoint-1',
    });

    // Assert
    expect(response.status).toBe(400);
    expect(service.addSyslogConfiguration).not.toHaveBeenCalled();
  });

  it('should add and remove a syslog endpoint', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const added = await send(routes, `${GROUP_PATH}/syslog-configurations`, 'POST', {
      vpcEndpointId: 'vpce-0abc',
    });
    const removed = await send(routes, `${GROUP_PATH}/syslog-configurations/vpce-0abc`, 'DELETE');

    // Assert
    expect(added.status).toBe(204);
    expect(service.addSyslogConfiguration).toHaveBeenCalledWith('/aws/lambda/orders', 'vpce-0abc');
    expect(removed.status).toBe(204);
    expect(service.removeSyslogConfiguration).toHaveBeenCalledWith(
      '/aws/lambda/orders',
      'vpce-0abc',
    );
  });
});
