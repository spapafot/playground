import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callRoute, createTestLambdaContext } from '../lambda-test-context.js';
import { deleteFunction } from '../functions/functions-service.js';
import { publishVersion } from './versions-service.js';
import { createVersionsRoutes } from './routes.js';

vi.mock('../functions/functions-service.js');
vi.mock('./versions-service.js');

const FUNCTION_PATH = '/functions/my-function';
const context = createTestLambdaContext();
const routes = createVersionsRoutes(context);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(deleteFunction).mockResolvedValue(undefined as never);
  vi.mocked(publishVersion).mockResolvedValue({ version: '1' } as never);
});

describe('Lambda versions and aliases routes', () => {
  it('should refuse to delete $LATEST as a version', async () => {
    const response = await callRoute(routes, `${FUNCTION_PATH}/versions/$LATEST`, 'DELETE');

    expect(response.status).toBe(400);
    expect(deleteFunction).not.toHaveBeenCalled();
  });

  it('should delete a published version through deleteFunction with its qualifier', async () => {
    await callRoute(routes, `${FUNCTION_PATH}/versions/3`, 'DELETE');

    expect(deleteFunction).toHaveBeenCalledWith(context, 'my-function', '3');
  });

  it('should publish a version with 201 under "version"', async () => {
    const response = await callRoute(routes, `${FUNCTION_PATH}/versions`, 'POST', {});

    expect(response).toEqual({ status: 201, body: { version: { version: '1' } } });
  });

  it('should refuse an alias name made only of digits', async () => {
    const response = await callRoute(routes, `${FUNCTION_PATH}/aliases`, 'POST', {
      name: '123',
      functionVersion: '1',
    });

    expect(response.status).toBe(400);
  });

  it('should refuse a weight above 100 percent', async () => {
    const response = await callRoute(routes, `${FUNCTION_PATH}/aliases`, 'POST', {
      name: 'live',
      functionVersion: '1',
      additionalVersion: { version: '2', weight: 101 },
    });

    expect(response.status).toBe(400);
  });
});
