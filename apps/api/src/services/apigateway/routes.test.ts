import { describe, expect, it, vi } from 'vitest';
import type { ApigatewayService } from './apis/apis-service.js';
import type { HttpApiService } from './http-apis/http-api-service.js';
import type { RestApiService } from './rest-apis/rest-api-service.js';
import type { ApigatewayServices } from './routes.js';
import { createApigatewayRoutes } from './routes.js';

const API_ID = 'a1b2c3d4e5';
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:orders-handler';
const HTTP_NO_CONTENT = 204;

function createStubs() {
  const apis = { listApis: vi.fn().mockResolvedValue([]) };
  const httpApis = {
    createHttpApi: vi.fn().mockResolvedValue({ id: API_ID }),
    updateRoute: vi.fn().mockResolvedValue({ id: 'r1' }),
    createStage: vi.fn().mockResolvedValue({ name: 'dev' }),
    deleteStage: vi.fn().mockResolvedValue(undefined),
    updateCors: vi.fn().mockResolvedValue({ id: API_ID }),
    reimportApi: vi.fn().mockResolvedValue({ api: { id: API_ID }, warnings: [] }),
    updateDefaultRouteSettings: vi.fn().mockResolvedValue({ name: 'dev' }),
    updateRouteSettings: vi.fn().mockResolvedValue({ name: 'dev' }),
    deleteRouteSettings: vi.fn().mockResolvedValue(undefined),
    getTags: vi.fn().mockResolvedValue({ env: 'dev' }),
    setTags: vi.fn().mockResolvedValue(undefined),
  };
  const restApis = {
    createResource: vi.fn().mockResolvedValue({ id: 'res1' }),
    getMethod: vi.fn().mockResolvedValue({ httpMethod: 'GET' }),
    deploy: vi.fn().mockResolvedValue({ deploymentId: 'dep1' }),
    getTags: vi.fn().mockResolvedValue({ team: 'core' }),
    setTags: vi.fn().mockResolvedValue(undefined),
  };
  return { apis, httpApis, restApis };
}

function createApp(stubs = createStubs()) {
  const routes = createApigatewayRoutes({
    apis: stubs.apis as unknown as ApigatewayService,
    httpApis: stubs.httpApis as unknown as HttpApiService,
    restApis: stubs.restApis as unknown as RestApiService,
  } as ApigatewayServices);
  return { stubs, routes };
}

async function call(
  routes: ReturnType<typeof createApigatewayRoutes>,
  path: string,
  method = 'GET',
  body?: unknown,
) {
  const response = await routes.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseBody = response.status === HTTP_NO_CONTENT ? null : await response.json();
  return { status: response.status, body: responseBody };
}

const validWizardBody = {
  name: 'orders-api',
  ipAddressType: 'ipv4',
  integrations: [{ key: 'i1', type: 'lambda', functionArn: FUNCTION_ARN, grantPermission: true }],
  routes: [{ method: 'GET', path: '/orders', integrationKey: 'i1' }],
  stages: [{ name: '$default', autoDeploy: true }],
};

describe('API Gateway routes', () => {
  describe('GET /apis', () => {
    it('should answer the merged API list under the apis key', async () => {
      // Arrange
      const stubs = createStubs();
      stubs.apis.listApis.mockResolvedValue([{ id: API_ID, protocol: 'HTTP' }]);
      const { routes } = createApp(stubs);

      // Act
      const response = await call(routes, '/apis');

      // Assert
      expect(response).toEqual({ status: 200, body: { apis: [{ id: API_ID, protocol: 'HTTP' }] } });
    });
  });

  describe('POST /http-apis', () => {
    it('should create the API from the wizard and answer 201', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(routes, '/http-apis', 'POST', validWizardBody);

      // Assert
      expect(response).toEqual({ status: 201, body: { api: { id: API_ID } } });
      expect(stubs.httpApis.createHttpApi).toHaveBeenCalledWith(validWizardBody);
    });

    it.each([
      [
        'a route path without a leading slash',
        { routes: [{ method: 'GET', path: 'hello', integrationKey: 'i1' }] },
      ],
      [
        'a route pointing at an unknown integration',
        { routes: [{ method: 'GET', path: '/orders', integrationKey: 'missing' }] },
      ],
      [
        'the same route twice',
        {
          routes: [
            { method: 'GET', path: '/orders', integrationKey: 'i1' },
            { method: 'GET', path: '/orders', integrationKey: null },
          ],
        },
      ],
      ['a stage name with a blank', { stages: [{ name: 'has space', autoDeploy: false }] }],
      [
        'a Lambda function given by name instead of ARN',
        {
          integrations: [
            { key: 'i1', type: 'lambda', functionArn: 'orders-handler', grantPermission: true },
          ],
        },
      ],
      [
        'an HTTP integration without an http(s) URL',
        { integrations: [{ key: 'i1', type: 'http', method: 'GET', url: 'example.com' }] },
      ],
      ['an empty name', { name: '  ' }],
    ])('should answer 400 for %s', async (_case, override) => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(routes, '/http-apis', 'POST', {
        ...validWizardBody,
        ...override,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
      expect(stubs.httpApis.createHttpApi).not.toHaveBeenCalled();
    });
  });

  describe('PATCH /http-apis/:apiId/routes/:routeId', () => {
    it('should pass null to detach the integration of the route', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(routes, `/http-apis/${API_ID}/routes/r1`, 'PATCH', {
        integrationId: null,
      });

      // Assert
      expect(response).toEqual({ status: 200, body: { route: { id: 'r1' } } });
      expect(stubs.httpApis.updateRoute).toHaveBeenCalledWith(API_ID, 'r1', {
        integrationId: null,
      });
    });

    it('should pass a new method and path', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      await call(routes, `/http-apis/${API_ID}/routes/r1`, 'PATCH', {
        method: 'POST',
        path: '/orders',
      });

      // Assert
      expect(stubs.httpApis.updateRoute).toHaveBeenCalledWith(API_ID, 'r1', {
        method: 'POST',
        path: '/orders',
      });
    });

    it('should pass a new method alone, which keeps the path that the route has now', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(routes, `/http-apis/${API_ID}/routes/r1`, 'PATCH', {
        method: 'POST',
      });

      // Assert
      expect(response.status).toBe(200);
      expect(stubs.httpApis.updateRoute).toHaveBeenCalledWith(API_ID, 'r1', { method: 'POST' });
    });

    it('should answer 400 for a method that does not exist', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(routes, `/http-apis/${API_ID}/routes/r1`, 'PATCH', {
        method: 'SEND',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(stubs.httpApis.updateRoute).not.toHaveBeenCalled();
    });
  });

  describe('HTTP API stages', () => {
    it('should create a stage and answer 201', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(routes, `/http-apis/${API_ID}/stages`, 'POST', {
        name: 'dev',
        autoDeploy: false,
      });

      // Assert
      expect(response).toEqual({ status: 201, body: { stage: { name: 'dev' } } });
      expect(stubs.httpApis.createStage).toHaveBeenCalledWith(API_ID, {
        name: 'dev',
        autoDeploy: false,
      });
    });

    it('should decode the $default stage name of a delete', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(
        routes,
        `/http-apis/${API_ID}/stages/${encodeURIComponent('$default')}`,
        'DELETE',
      );

      // Assert
      expect(response.status).toBe(HTTP_NO_CONTENT);
      expect(stubs.httpApis.deleteStage).toHaveBeenCalledWith(API_ID, '$default');
    });
  });

  describe('HTTP API CORS', () => {
    const cors = {
      allowOrigins: ['https://example.com'],
      allowHeaders: [],
      allowMethods: ['GET'],
      exposeHeaders: [],
      maxAge: 0,
      allowCredentials: true,
    };

    it('should save the CORS configuration and answer the API', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(routes, `/http-apis/${API_ID}/cors`, 'PUT', cors);

      // Assert
      expect(response).toEqual({ status: 200, body: { api: { id: API_ID } } });
      expect(stubs.httpApis.updateCors).toHaveBeenCalledWith(API_ID, cors);
    });

    it('should answer 400 for credentials with every origin allowed', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(routes, `/http-apis/${API_ID}/cors`, 'PUT', {
        ...cors,
        allowOrigins: ['*'],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(stubs.httpApis.updateCors).not.toHaveBeenCalled();
    });

    it('should answer 400 for a method CORS does not know', async () => {
      // Arrange
      const { routes } = createApp();

      // Act
      const response = await call(routes, `/http-apis/${API_ID}/cors`, 'PUT', {
        ...cors,
        allowMethods: ['FETCH'],
      });

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('PUT /http-apis/:apiId/definition', () => {
    it('should reimport the definition and answer the API with the warnings', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(routes, `/http-apis/${API_ID}/definition`, 'PUT', {
        body: '{"openapi":"3.0.1"}',
        failOnWarnings: false,
      });

      // Assert
      expect(response).toEqual({ status: 200, body: { api: { id: API_ID }, warnings: [] } });
      expect(stubs.httpApis.reimportApi).toHaveBeenCalledWith(API_ID, '{"openapi":"3.0.1"}', false);
    });

    it('should answer 400 for an empty definition', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(routes, `/http-apis/${API_ID}/definition`, 'PUT', {
        body: '  ',
        failOnWarnings: false,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(stubs.httpApis.reimportApi).not.toHaveBeenCalled();
    });
  });

  describe('HTTP API route settings', () => {
    it('should pass default route throttling to the service', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(
        routes,
        `/http-apis/${API_ID}/stages/dev/default-route-settings`,
        'PUT',
        { throttling: { burstLimit: 2000, rateLimit: 1000.5 } },
      );

      // Assert
      expect(response).toEqual({ status: 200, body: { stage: { name: 'dev' } } });
      expect(stubs.httpApis.updateDefaultRouteSettings).toHaveBeenCalledWith(API_ID, 'dev', {
        throttling: { burstLimit: 2000, rateLimit: 1000.5 },
      });
    });

    it('should pass one limit alone', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      await call(routes, `/http-apis/${API_ID}/stages/dev/default-route-settings`, 'PUT', {
        throttling: { rateLimit: 10 },
      });

      // Assert
      expect(stubs.httpApis.updateDefaultRouteSettings).toHaveBeenCalledWith(API_ID, 'dev', {
        throttling: { rateLimit: 10 },
      });
    });

    it('should answer 400 for a negative or fractional burst limit', async () => {
      // Arrange
      const { routes } = createApp();
      const path = `/http-apis/${API_ID}/stages/dev/default-route-settings`;

      // Act
      const negative = await call(routes, path, 'PUT', {
        throttling: { burstLimit: -1, rateLimit: 10 },
      });
      const fractional = await call(routes, path, 'PUT', {
        throttling: { burstLimit: 1.5, rateLimit: 10 },
      });

      // Assert
      expect([negative.status, fractional.status]).toEqual([400, 400]);
    });

    it('should split the route key from the settings of one route', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      await call(routes, `/http-apis/${API_ID}/stages/$default/route-settings`, 'PUT', {
        routeKey: 'GET /orders/{id}',
        detailedMetricsEnabled: true,
      });

      // Assert
      expect(stubs.httpApis.updateRouteSettings).toHaveBeenCalledWith(
        API_ID,
        '$default',
        'GET /orders/{id}',
        { detailedMetricsEnabled: true },
      );
    });

    it('should decode an encoded route key, slash included, when deleting its settings', async () => {
      // Arrange
      const { routes, stubs } = createApp();
      const routeKey = encodeURIComponent('GET /orders/{id}');

      // Act
      const response = await call(
        routes,
        `/http-apis/${API_ID}/stages/dev/route-settings/${routeKey}`,
        'DELETE',
      );

      // Assert
      expect(response.status).toBe(204);
      expect(stubs.httpApis.deleteRouteSettings).toHaveBeenCalledWith(
        API_ID,
        'dev',
        'GET /orders/{id}',
      );
    });
  });

  describe('REST API resources and methods', () => {
    it('should create a resource for a {parameter} path part', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(routes, `/rest-apis/${API_ID}/resources`, 'POST', {
        parentId: 'root',
        pathPart: '{petId}',
      });

      // Assert
      expect(response).toEqual({ status: 201, body: { resource: { id: 'res1' } } });
      expect(stubs.restApis.createResource).toHaveBeenCalledWith(API_ID, 'root', '{petId}');
    });

    it.each([['a/b'], ['has space'], ['{unclosed'], ['']])(
      'should answer 400 for the path part "%s"',
      async (pathPart) => {
        // Arrange
        const { routes, stubs } = createApp();

        // Act
        const response = await call(routes, `/rest-apis/${API_ID}/resources`, 'POST', {
          parentId: 'root',
          pathPart,
        });

        // Assert
        expect(response.status).toBe(400);
        expect(stubs.restApis.createResource).not.toHaveBeenCalled();
      },
    );

    it('should answer 400 for an unknown HTTP method', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(routes, `/rest-apis/${API_ID}/resources/res1/methods/FETCH`);

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
      expect(stubs.restApis.getMethod).not.toHaveBeenCalled();
    });

    it('should answer a known method under the method key', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(routes, `/rest-apis/${API_ID}/resources/res1/methods/GET`);

      // Assert
      expect(response).toEqual({ status: 200, body: { method: { httpMethod: 'GET' } } });
      expect(stubs.restApis.getMethod).toHaveBeenCalledWith(API_ID, 'res1', 'GET');
    });
  });

  describe('POST /rest-apis/:apiId/deployments', () => {
    it('should deploy to the stage and answer 201 with the deployment', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(routes, `/rest-apis/${API_ID}/deployments`, 'POST', {
        stageName: 'prod',
        description: 'First release',
      });

      // Assert
      expect(response).toEqual({ status: 201, body: { deployment: { deploymentId: 'dep1' } } });
      expect(stubs.restApis.deploy).toHaveBeenCalledWith(API_ID, {
        stageName: 'prod',
        description: 'First release',
      });
    });

    it('should answer 400 for the $default stage name, which REST APIs do not have', async () => {
      // Arrange
      const { routes, stubs } = createApp();

      // Act
      const response = await call(routes, `/rest-apis/${API_ID}/deployments`, 'POST', {
        stageName: '$default',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(stubs.restApis.deploy).not.toHaveBeenCalled();
    });
  });

  describe('API tags', () => {
    it('should answer the tags of an HTTP API under the tags key', async () => {
      // Arrange
      const { stubs, routes } = createApp();

      // Act
      const response = await call(routes, `/http-apis/${API_ID}/tags`);

      // Assert
      expect(response).toEqual({ status: 200, body: { tags: { env: 'dev' } } });
      expect(stubs.httpApis.getTags).toHaveBeenCalledWith(API_ID);
    });

    it('should replace the tags of a REST API and answer 204', async () => {
      // Arrange
      const { stubs, routes } = createApp();

      // Act
      const response = await call(routes, `/rest-apis/${API_ID}/tags`, 'PUT', {
        tags: { team: 'core', empty: '' },
        loaded: { team: 'web' },
      });

      // Assert
      expect(response.status).toBe(HTTP_NO_CONTENT);
      expect(stubs.restApis.setTags).toHaveBeenCalledWith(
        API_ID,
        { team: 'core', empty: '' },
        { team: 'web' },
      );
    });

    it('should answer 400 for an empty tag key or more than 50 tags', async () => {
      // Arrange
      const { stubs, routes } = createApp();
      const tooManyTags = Object.fromEntries(
        Array.from({ length: 51 }, (_unused, index) => [`key-${index}`, 'value']),
      );

      // Act
      const emptyKey = await call(routes, `/http-apis/${API_ID}/tags`, 'PUT', {
        tags: { '': 'x' },
      });
      const tooMany = await call(routes, `/rest-apis/${API_ID}/tags`, 'PUT', { tags: tooManyTags });

      // Assert
      expect(emptyKey.status).toBe(400);
      expect(tooMany.status).toBe(400);
      expect(stubs.httpApis.setTags).not.toHaveBeenCalled();
      expect(stubs.restApis.setTags).not.toHaveBeenCalled();
    });
  });
});
