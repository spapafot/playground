import { describe, expect, it, vi } from 'vitest';
import type { LambdaService } from './lambda-service.js';
import { createLambdaRoutes } from './routes.js';

const HTTP_NO_CONTENT = 204;
const FUNCTION_PATH = '/functions/my-function';

function createServiceStub() {
  return {
    listFunctions: vi.fn().mockResolvedValue([]),
    createFunction: vi.fn().mockResolvedValue({ functionName: 'my-function' }),
    getFunction: vi.fn().mockResolvedValue({ functionName: 'my-function' }),
    deleteFunction: vi.fn().mockResolvedValue(undefined),
    getFunctionCode: vi.fn().mockResolvedValue({ files: [] }),
    deployFunctionCode: vi.fn().mockResolvedValue({ functionName: 'my-function' }),
    updateConfiguration: vi.fn().mockResolvedValue({ functionName: 'my-function' }),
    invokeFunction: vi.fn().mockResolvedValue({ statusCode: 200 }),
    getPolicy: vi.fn().mockResolvedValue({ statements: [] }),
    addPermission: vi.fn().mockResolvedValue({ sid: 'sns-orders' }),
    replacePermission: vi.fn().mockResolvedValue({ sid: 'sns-orders' }),
    listEventSourceMappings: vi.fn().mockResolvedValue([]),
    listEventSourceMappingsForSource: vi.fn().mockResolvedValue([{ uuid: 'uuid-1' }]),
    createEventSourceMapping: vi.fn().mockResolvedValue({ uuid: 'uuid-1' }),
    listVersions: vi.fn().mockResolvedValue([]),
    publishVersion: vi.fn().mockResolvedValue({ version: '1' }),
    createAlias: vi.fn().mockResolvedValue({ name: 'live' }),
    listRecentInvocations: vi.fn().mockResolvedValue([]),
    getFunctionMetrics: vi.fn().mockResolvedValue([]),
  };
}

function setUp() {
  const service = createServiceStub();
  return { service, routes: createLambdaRoutes(service as unknown as LambdaService) };
}

async function call(
  routes: ReturnType<typeof createLambdaRoutes>,
  path: string,
  method = 'GET',
  body?: unknown,
) {
  const response = await routes.request(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseBody: unknown = response.status === HTTP_NO_CONTENT ? null : await response.json();
  return { status: response.status, body: responseBody as Record<string, unknown> };
}

const VALID_FUNCTION = {
  functionName: 'my-function',
  runtime: 'nodejs22.x',
  architecture: 'x86_64',
  executionRole: { type: 'create' },
};

describe('Lambda routes', () => {
  describe('functions', () => {
    it('should list functions under "functions"', async () => {
      const { routes } = setUp();

      const response = await call(routes, '/functions');

      expect(response).toEqual({ status: 200, body: { functions: [] } });
    });

    it('should create a function and answer 201 with it under "function"', async () => {
      // Arrange
      const { routes, service } = setUp();

      // Act
      const response = await call(routes, '/functions', 'POST', VALID_FUNCTION);

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({ function: { functionName: 'my-function' } });
      expect(service.createFunction).toHaveBeenCalledWith(VALID_FUNCTION);
    });

    it('should refuse a function name with spaces', async () => {
      const { routes, service } = setUp();

      const response = await call(routes, '/functions', 'POST', {
        ...VALID_FUNCTION,
        functionName: 'bad name',
      });

      expect(response.status).toBe(400);
      expect(service.createFunction).not.toHaveBeenCalled();
    });

    it('should refuse a runtime the emulator cannot run', async () => {
      const { routes } = setUp();

      const response = await call(routes, '/functions', 'POST', {
        ...VALID_FUNCTION,
        runtime: 'java21',
      });

      expect(response.status).toBe(400);
    });

    it('should pass the qualifier of a version to the detail lookup', async () => {
      const { routes, service } = setUp();

      await call(routes, `${FUNCTION_PATH}?qualifier=1`);

      expect(service.getFunction).toHaveBeenCalledWith('my-function', '1');
    });

    it('should delete a function with 204', async () => {
      const { routes, service } = setUp();

      const response = await call(routes, FUNCTION_PATH, 'DELETE');

      expect(response.status).toBe(HTTP_NO_CONTENT);
      expect(service.deleteFunction).toHaveBeenCalledWith('my-function');
    });
  });

  describe('code and invocations', () => {
    it('should answer the code under "code"', async () => {
      const { routes } = setUp();

      const response = await call(routes, `${FUNCTION_PATH}/code`);

      expect(response.body).toEqual({ code: { files: [] } });
    });

    it.each(['../outside.js', '/absolute.js', 'a//b.js'])(
      'should refuse the unsafe file path %s',
      async (path) => {
        const { routes, service } = setUp();

        const response = await call(routes, `${FUNCTION_PATH}/code`, 'PUT', {
          files: [{ path, content: 'x' }],
        });

        expect(response.status).toBe(400);
        expect(service.deployFunctionCode).not.toHaveBeenCalled();
      },
    );

    it('should refuse an event that is not JSON', async () => {
      const { routes } = setUp();

      const response = await call(routes, `${FUNCTION_PATH}/invoke`, 'POST', {
        payload: 'not json',
      });

      expect(response.status).toBe(400);
    });

    it('should invoke synchronously by default and answer under "result"', async () => {
      const { routes, service } = setUp();

      const response = await call(routes, `${FUNCTION_PATH}/invoke`, 'POST', { payload: '{}' });

      expect(response.body).toEqual({ result: { statusCode: 200 } });
      expect(service.invokeFunction).toHaveBeenCalledWith('my-function', {
        payload: '{}',
        invocationType: 'RequestResponse',
      });
    });
  });

  describe('configuration', () => {
    it('should refuse an environment variable key that starts with a digit', async () => {
      const { routes } = setUp();

      const response = await call(routes, `${FUNCTION_PATH}/configuration`, 'PATCH', {
        environment: { '1BAD': 'x' },
      });

      expect(response.status).toBe(400);
    });

    it('should refuse a timeout above 15 minutes', async () => {
      const { routes } = setUp();

      const response = await call(routes, `${FUNCTION_PATH}/configuration`, 'PATCH', {
        timeout: 901,
      });

      expect(response.status).toBe(400);
    });
  });

  describe('resource-based policy statements', () => {
    const STATEMENTS_PATH = `${FUNCTION_PATH}/policy/statements`;
    const PERMISSION = {
      statementId: 'sns-orders',
      principal: 'sns.amazonaws.com',
      action: 'lambda:InvokeFunction',
      sourceArn: 'arn:aws:sns:us-east-1:000000000000:orders',
      sourceAccount: '000000000000',
    };

    it('should add a statement with 201 under "statement"', async () => {
      // Arrange
      const { routes, service } = setUp();

      // Act
      const response = await call(routes, STATEMENTS_PATH, 'POST', PERMISSION);

      // Assert
      expect(response).toEqual({ status: 201, body: { statement: { sid: 'sns-orders' } } });
      expect(service.addPermission).toHaveBeenCalledWith('my-function', PERMISSION);
    });

    it('should accept a statement ID of 100 characters', async () => {
      // Arrange
      const { routes } = setUp();
      const statementId = `${'a'.repeat(98)}-_`;

      // Act
      const response = await call(routes, STATEMENTS_PATH, 'POST', {
        ...PERMISSION,
        statementId,
      });

      // Assert
      expect(response.status).toBe(201);
    });

    it.each([
      ['a statement ID with a space', { statementId: 'sns orders' }],
      ['a statement ID with a period', { statementId: 'sns.orders' }],
      ['a statement ID over 100 characters', { statementId: 'a'.repeat(101) }],
      ['an empty statement ID', { statementId: '' }],
      ['a principal with a space', { principal: 'sns amazonaws.com' }],
      ['another action', { action: 'lambda:GetFunction' }],
      ['a source ARN that is not an ARN', { sourceArn: 'orders' }],
      ['a source account that is not 12 digits', { sourceAccount: '1234' }],
    ])('should refuse %s', async (_case, overrides) => {
      // Arrange
      const { routes, service } = setUp();

      // Act
      const response = await call(routes, STATEMENTS_PATH, 'POST', {
        ...PERMISSION,
        ...overrides,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(service.addPermission).not.toHaveBeenCalled();
    });

    it('should replace a statement under the ID in the path', async () => {
      // Arrange
      const { routes, service } = setUp();
      const fields = { principal: '000000000000', action: 'lambda:InvokeFunction' };

      // Act
      const response = await call(routes, `${STATEMENTS_PATH}/sns-orders`, 'PUT', fields);

      // Assert
      expect(response).toEqual({ status: 200, body: { statement: { sid: 'sns-orders' } } });
      expect(service.replacePermission).toHaveBeenCalledWith('my-function', 'sns-orders', fields);
    });
  });

  describe('triggers, versions and aliases', () => {
    it('should create an event source mapping with 201', async () => {
      const { routes } = setUp();

      const response = await call(routes, `${FUNCTION_PATH}/event-source-mappings`, 'POST', {
        eventSourceArn: 'arn:aws:sqs:us-east-1:000000000000:my-queue',
        enabled: false,
        batchSize: 10,
      });

      expect(response).toEqual({ status: 201, body: { eventSourceMapping: { uuid: 'uuid-1' } } });
    });

    it('should list the mappings of one event source', async () => {
      const { routes, service } = setUp();
      const queueArn = 'arn:aws:sqs:us-east-1:000000000000:my-queue';

      const response = await call(
        routes,
        `/event-source-mappings?eventSourceArn=${encodeURIComponent(queueArn)}`,
      );

      expect(response).toEqual({
        status: 200,
        body: { eventSourceMappings: [{ uuid: 'uuid-1' }] },
      });
      expect(service.listEventSourceMappingsForSource).toHaveBeenCalledWith(queueArn);
    });

    it('should refuse an event source that is not an ARN', async () => {
      const { routes, service } = setUp();

      const response = await call(routes, '/event-source-mappings?eventSourceArn=my-queue');

      expect(response.status).toBe(400);
      expect(service.listEventSourceMappingsForSource).not.toHaveBeenCalled();
    });

    it('should refuse to delete $LATEST as a version', async () => {
      const { routes, service } = setUp();

      const response = await call(routes, `${FUNCTION_PATH}/versions/$LATEST`, 'DELETE');

      expect(response.status).toBe(400);
      expect(service.deleteFunction).not.toHaveBeenCalled();
    });

    it('should delete a published version through deleteFunction with its qualifier', async () => {
      const { routes, service } = setUp();

      await call(routes, `${FUNCTION_PATH}/versions/3`, 'DELETE');

      expect(service.deleteFunction).toHaveBeenCalledWith('my-function', '3');
    });

    it('should publish a version with 201 under "version"', async () => {
      const { routes } = setUp();

      const response = await call(routes, `${FUNCTION_PATH}/versions`, 'POST', {});

      expect(response).toEqual({ status: 201, body: { version: { version: '1' } } });
    });

    it('should refuse an alias name made only of digits', async () => {
      const { routes } = setUp();

      const response = await call(routes, `${FUNCTION_PATH}/aliases`, 'POST', {
        name: '123',
        functionVersion: '1',
      });

      expect(response.status).toBe(400);
    });

    it('should refuse a weight above 100 percent', async () => {
      const { routes } = setUp();

      const response = await call(routes, `${FUNCTION_PATH}/aliases`, 'POST', {
        name: 'live',
        functionVersion: '1',
        additionalVersion: { version: '2', weight: 101 },
      });

      expect(response.status).toBe(400);
    });

    it('should list recent invocations under "invocations"', async () => {
      const { routes } = setUp();

      const response = await call(routes, `${FUNCTION_PATH}/invocations`);

      expect(response.body).toEqual({ invocations: [] });
    });
  });

  describe('metrics', () => {
    const START_MS = 1_763_200_000_000;
    const END_MS = START_MS + 3 * 3_600_000;

    it('should pass the window as dates and answer under "metrics"', async () => {
      // Arrange
      const { service, routes } = setUp();

      // Act
      const response = await call(
        routes,
        `${FUNCTION_PATH}/metrics?startTime=${START_MS}&endTime=${END_MS}&period=60`,
      );

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ metrics: [] });
      expect(service.getFunctionMetrics).toHaveBeenCalledWith('my-function', {
        startTime: new Date(START_MS),
        endTime: new Date(END_MS),
        period: 60,
      });
    });

    it.each([
      ['a missing period', `startTime=${START_MS}&endTime=${END_MS}`],
      ['a period that is not whole minutes', `startTime=${START_MS}&endTime=${END_MS}&period=90`],
      ['an end before the start', `startTime=${END_MS}&endTime=${START_MS}&period=60`],
      ['a time that is not a number', `startTime=yesterday&endTime=${END_MS}&period=60`],
      ['too many points per metric', `startTime=0&endTime=${END_MS}&period=60`],
    ])('should refuse %s', async (_case, query) => {
      // Arrange
      const { service, routes } = setUp();

      // Act
      const response = await call(routes, `${FUNCTION_PATH}/metrics?${query}`);

      // Assert
      expect(response.status).toBe(400);
      expect(service.getFunctionMetrics).not.toHaveBeenCalled();
    });
  });
});
