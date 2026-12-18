import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callRoute, createTestLambdaContext } from '../lambda-test-context.js';
import { createFunction } from './create-function.js';
import { listFunctions, getFunction, deleteFunction } from './functions-service.js';
import { createFunctionsRoutes } from './routes.js';

vi.mock('./create-function.js');
vi.mock('./functions-service.js');

const FUNCTION_PATH = '/functions/my-function';
const HTTP_NO_CONTENT = 204;
const VALID_FUNCTION = {
  functionName: 'my-function',
  runtime: 'nodejs22.x',
  architecture: 'x86_64',
  executionRole: { type: 'create' },
};
const context = createTestLambdaContext();
const routes = createFunctionsRoutes(context);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listFunctions).mockResolvedValue([] as never);
  vi.mocked(createFunction).mockResolvedValue({ functionName: 'my-function' } as never);
  vi.mocked(getFunction).mockResolvedValue({ functionName: 'my-function' } as never);
  vi.mocked(deleteFunction).mockResolvedValue(undefined as never);
});

describe('Lambda functions routes', () => {
  it('should list functions under "functions"', async () => {
    const response = await callRoute(routes, '/functions');

    expect(response).toEqual({ status: 200, body: { functions: [] } });
  });

  it('should create a function and answer 201 with it under "function"', async () => {
    // Act
    const response = await callRoute(routes, '/functions', 'POST', VALID_FUNCTION);

    // Assert
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ function: { functionName: 'my-function' } });
    expect(createFunction).toHaveBeenCalledWith(context, VALID_FUNCTION);
  });

  it('should refuse a function name with spaces', async () => {
    const response = await callRoute(routes, '/functions', 'POST', {
      ...VALID_FUNCTION,
      functionName: 'bad name',
    });

    expect(response.status).toBe(400);
    expect(createFunction).not.toHaveBeenCalled();
  });

  it('should refuse a runtime the emulator cannot run', async () => {
    const response = await callRoute(routes, '/functions', 'POST', {
      ...VALID_FUNCTION,
      runtime: 'java21',
    });

    expect(response.status).toBe(400);
  });

  it('should pass the qualifier of a version to the detail lookup', async () => {
    await callRoute(routes, `${FUNCTION_PATH}?qualifier=1`);

    expect(getFunction).toHaveBeenCalledWith(context, 'my-function', '1');
  });

  it('should delete a function with 204', async () => {
    const response = await callRoute(routes, FUNCTION_PATH, 'DELETE');

    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect(deleteFunction).toHaveBeenCalledWith(context, 'my-function');
  });

  it('should refuse an environment variable key that starts with a digit', async () => {
    const response = await callRoute(routes, `${FUNCTION_PATH}/configuration`, 'PATCH', {
      environment: { '1BAD': 'x' },
    });

    expect(response.status).toBe(400);
  });

  it('should refuse a timeout above 15 minutes', async () => {
    const response = await callRoute(routes, `${FUNCTION_PATH}/configuration`, 'PATCH', {
      timeout: 901,
    });

    expect(response.status).toBe(400);
  });
});
