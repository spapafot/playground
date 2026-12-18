import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callRoute, createTestLambdaContext } from '../lambda-test-context.js';
import { getFunctionCode, deployFunctionCode } from './code-service.js';
import { createCodeRoutes } from './routes.js';

vi.mock('./code-service.js');

const FUNCTION_PATH = '/functions/my-function';
const context = createTestLambdaContext();
const routes = createCodeRoutes(context);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getFunctionCode).mockResolvedValue({ files: [] } as never);
  vi.mocked(deployFunctionCode).mockResolvedValue({ functionName: 'my-function' } as never);
});

describe('Lambda code routes', () => {
  it('should answer the code under "code"', async () => {
    const response = await callRoute(routes, `${FUNCTION_PATH}/code`);

    expect(response.body).toEqual({ code: { files: [] } });
  });

  it.each(['../outside.js', '/absolute.js', 'a//b.js'])(
    'should refuse the unsafe file path %s',
    async (path) => {
      const response = await callRoute(routes, `${FUNCTION_PATH}/code`, 'PUT', {
        files: [{ path, content: 'x' }],
      });

      expect(response.status).toBe(400);
      expect(deployFunctionCode).not.toHaveBeenCalled();
    },
  );
});
