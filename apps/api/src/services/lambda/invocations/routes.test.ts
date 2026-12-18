import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callRoute, createTestLambdaContext } from '../lambda-test-context.js';
import { invokeFunction } from './invocations-service.js';
import { createInvocationsRoutes } from './routes.js';

vi.mock('./invocations-service.js');

const FUNCTION_PATH = '/functions/my-function';
const context = createTestLambdaContext();
const routes = createInvocationsRoutes(context);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(invokeFunction).mockResolvedValue({ statusCode: 200 } as never);
});

describe('Lambda invocations routes', () => {
  it('should refuse an event that is not JSON', async () => {
    const response = await callRoute(routes, `${FUNCTION_PATH}/invoke`, 'POST', {
      payload: 'not json',
    });

    expect(response.status).toBe(400);
  });

  it('should invoke synchronously by default and answer under "result"', async () => {
    const response = await callRoute(routes, `${FUNCTION_PATH}/invoke`, 'POST', { payload: '{}' });

    expect(response.body).toEqual({ result: { statusCode: 200 } });
    expect(invokeFunction).toHaveBeenCalledWith(context, 'my-function', {
      payload: '{}',
      invocationType: 'RequestResponse',
    });
  });
});
