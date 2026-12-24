import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import type { RestMethodsService } from './rest-methods-service.js';
import { createRestMethodRoutes, REST_METHOD_BASE_PATH } from './routes.js';

const METHOD_PATH = '/rest-apis/r1/resources/res1/methods/GET';
const HTTP_NO_CONTENT = 204;
const VALID_METHOD_REQUEST = {
  authorization: { authorizationType: 'NONE', authorizerId: null, authorizationScopes: [] },
  apiKeyRequired: true,
  requestValidator: 'NONE',
  operationName: '',
  requestParameters: { 'method.request.querystring.q': true },
  requestModels: { 'application/json': 'Empty' },
};

function createStub() {
  return {
    updateMethodRequest: vi.fn().mockResolvedValue({ httpMethod: 'GET' }),
    updateIntegrationRequest: vi.fn().mockResolvedValue({ httpMethod: 'GET' }),
    createMethodResponse: vi.fn().mockResolvedValue({ httpMethod: 'GET' }),
    updateMethodResponse: vi.fn().mockResolvedValue({ httpMethod: 'GET' }),
    deleteMethodResponse: vi.fn().mockResolvedValue(undefined),
    createIntegrationResponse: vi.fn().mockResolvedValue({ httpMethod: 'GET' }),
    updateIntegrationResponse: vi.fn().mockResolvedValue({ httpMethod: 'GET' }),
    deleteIntegrationResponse: vi.fn().mockResolvedValue(undefined),
  };
}

function createApp(stub = createStub()) {
  const app = new Hono().route(
    REST_METHOD_BASE_PATH,
    createRestMethodRoutes(stub as unknown as RestMethodsService),
  );
  return { app, stub };
}

async function call(app: Hono, path: string, method: string, body?: unknown) {
  const response = await app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = response.status === HTTP_NO_CONTENT ? null : await response.json();
  return { status: response.status, body: json };
}

describe('REST method routes', () => {
  it('should save the method request of a known method', async () => {
    // Arrange
    const { app, stub } = createApp();

    // Act
    const response = await call(app, `${METHOD_PATH}/method-request`, 'PUT', VALID_METHOD_REQUEST);

    // Assert
    expect(response.status).toBe(200);
    expect(stub.updateMethodRequest).toHaveBeenCalledWith(
      { restApiId: 'r1', resourceId: 'res1', httpMethod: 'GET' },
      VALID_METHOD_REQUEST,
    );
  });

  it('should answer 400 for an unknown HTTP method', async () => {
    // Arrange
    const { app, stub } = createApp();

    // Act
    const response = await call(
      app,
      '/rest-apis/r1/resources/res1/methods/FETCH/method-request',
      'PUT',
      VALID_METHOD_REQUEST,
    );

    // Assert
    expect(response.status).toBe(400);
    expect(stub.updateMethodRequest).not.toHaveBeenCalled();
  });

  it('should answer 400 for a request parameter outside method.request', async () => {
    // Arrange
    const { app } = createApp();

    // Act
    const response = await call(app, `${METHOD_PATH}/method-request`, 'PUT', {
      ...VALID_METHOD_REQUEST,
      requestParameters: { nonsense: true },
    });

    // Assert
    expect(response.status).toBe(400);
  });

  it.each([
    ['arn:aws:lambda:us-east-1:000000000000:function:${stageVariables.fn}', 200],
    ['${stageVariables.arn}', 200],
    ['arn:aws:lambda:us-east-1:000000000000:function:$(fn)', 400],
  ])('should take a function with a stage variable, and refuse others: %s', async (fn, status) => {
    // Arrange
    const { app } = createApp();

    // Act
    const response = await call(app, `${METHOD_PATH}/integration-request`, 'PUT', {
      integration: { type: 'lambda', functionArn: fn, proxy: true, grantPermission: true },
    });

    // Assert
    expect(response.status).toBe(status);
  });

  it('should answer 400 for an integration timeout above 29 seconds', async () => {
    // Arrange
    const { app } = createApp();

    // Act
    const response = await call(app, `${METHOD_PATH}/integration-request`, 'PUT', {
      integration: { type: 'mock' },
      timeoutInMillis: 30000,
      passthroughBehavior: 'WHEN_NO_MATCH',
      contentHandling: null,
      requestParameters: {},
      requestTemplates: {},
    });

    // Assert
    expect(response.status).toBe(400);
  });

  it('should create a method response and answer 201', async () => {
    // Arrange
    const { app, stub } = createApp();

    // Act
    const response = await call(app, `${METHOD_PATH}/method-responses`, 'POST', {
      statusCode: '404',
      headers: { 'X-Id': true },
      models: {},
    });

    // Assert
    expect(response.status).toBe(201);
    expect(stub.createMethodResponse).toHaveBeenCalledWith(
      { restApiId: 'r1', resourceId: 'res1', httpMethod: 'GET' },
      '404',
      { headers: { 'X-Id': true }, models: {} },
    );
  });

  it('should answer 400 for a status code outside 100-599', async () => {
    // Arrange
    const { app, stub } = createApp();

    // Act
    const response = await call(app, `${METHOD_PATH}/integration-responses/600`, 'DELETE');

    // Assert
    expect(response.status).toBe(400);
    expect(stub.deleteIntegrationResponse).not.toHaveBeenCalled();
  });

  it('should delete a method response and answer 204', async () => {
    // Arrange
    const { app, stub } = createApp();

    // Act
    const response = await call(app, `${METHOD_PATH}/method-responses/404`, 'DELETE');

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect(stub.deleteMethodResponse).toHaveBeenCalledWith(
      { restApiId: 'r1', resourceId: 'res1', httpMethod: 'GET' },
      '404',
    );
  });
});
