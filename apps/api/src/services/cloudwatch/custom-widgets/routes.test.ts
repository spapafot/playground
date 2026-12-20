import { describe, expect, it, vi } from 'vitest';
import type { CustomWidgetsService } from './custom-widgets-service.js';
import { createCustomWidgetsRoutes } from './routes.js';

const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const widgetContext = {
  dashboardName: 'ops',
  widgetId: 'widget-1',
  title: 'Hello',
  timeRange: { mode: 'absolute', start: 1000, end: 2000 },
  period: 300,
  isAutoPeriod: true,
  width: 400,
  height: 300,
};

function createApp() {
  const service = {
    callCustomWidget: vi.fn().mockResolvedValue({ kind: 'html', content: '<p>Hi</p>' }),
  };
  return {
    service,
    routes: createCustomWidgetsRoutes(service as unknown as CustomWidgetsService),
  };
}

function post(routes: ReturnType<typeof createCustomWidgetsRoutes>, body: unknown) {
  return routes.request('/custom-widgets/call', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('custom widget routes', () => {
  it('should call the function with empty parameters by default', async () => {
    // Arrange
    const { service, routes } = createApp();

    // Act
    const response = await post(routes, { endpoint: 'customWidgetHello', widgetContext });

    // Assert
    expect(response.status).toBe(HTTP_OK);
    expect(await response.json()).toEqual({ result: { kind: 'html', content: '<p>Hi</p>' } });
    expect(service.callCustomWidget).toHaveBeenCalledWith({
      endpoint: 'customWidgetHello',
      params: {},
      widgetContext,
    });
  });

  it("should pass on the form field values of a cwdb-action's call", async () => {
    // Arrange
    const { service, routes } = createApp();

    // Act
    const response = await post(routes, {
      endpoint: 'nextPage',
      params: { page: 2 },
      widgetContext,
      forms: { region: 'us-east-1' },
    });

    // Assert
    expect(response.status).toBe(HTTP_OK);
    expect(service.callCustomWidget).toHaveBeenCalledWith(
      expect.objectContaining({ params: { page: 2 }, forms: { region: 'us-east-1' } }),
    );
  });

  it('should refuse form field values that are not text', async () => {
    const { service, routes } = createApp();

    const response = await post(routes, { endpoint: 'f', widgetContext, forms: { count: 1 } });

    expect(response.status).toBe(HTTP_BAD_REQUEST);
    expect(service.callCustomWidget).not.toHaveBeenCalled();
  });

  it('should refuse a function that is not a name or an ARN, and parameters that are not an object', async () => {
    const { service, routes } = createApp();

    const badEndpoint = await post(routes, { endpoint: 'my function', widgetContext });
    const badParams = await post(routes, { endpoint: 'f', params: [1], widgetContext });

    expect(badEndpoint.status).toBe(HTTP_BAD_REQUEST);
    expect(badParams.status).toBe(HTTP_BAD_REQUEST);
    expect(service.callCustomWidget).not.toHaveBeenCalled();
  });
});
