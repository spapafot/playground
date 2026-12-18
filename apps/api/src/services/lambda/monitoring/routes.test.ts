import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callRoute, createTestLambdaContext } from '../lambda-test-context.js';
import { listRecentInvocations } from './recent-invocations.js';
import { getFunctionMetrics } from './function-metrics.js';
import { createMonitoringRoutes } from './routes.js';

vi.mock('./recent-invocations.js');
vi.mock('./function-metrics.js');

const FUNCTION_PATH = '/functions/my-function';
const context = createTestLambdaContext();
const routes = createMonitoringRoutes(context);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listRecentInvocations).mockResolvedValue([] as never);
  vi.mocked(getFunctionMetrics).mockResolvedValue([] as never);
});

describe('Lambda monitoring routes', () => {
  it('should list recent invocations under "invocations"', async () => {
    const response = await callRoute(routes, `${FUNCTION_PATH}/invocations`);

    expect(response.body).toEqual({ invocations: [] });
  });

  const START_MS = 1_763_200_000_000;
  const END_MS = START_MS + 3 * 3_600_000;

  it('should pass the window as dates and answer under "metrics"', async () => {
    // Act
    const response = await callRoute(
      routes,
      `${FUNCTION_PATH}/metrics?startTime=${START_MS}&endTime=${END_MS}&period=60`,
    );

    // Assert
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ metrics: [] });
    expect(getFunctionMetrics).toHaveBeenCalledWith(
      context.cloudWatch(),
      'my-function',
      { startTime: new Date(START_MS), endTime: new Date(END_MS), period: 60 },
      undefined,
    );
  });

  it('should pass the resource that filters the metrics', async () => {
    // Act
    const response = await callRoute(
      routes,
      `${FUNCTION_PATH}/metrics?startTime=${START_MS}&endTime=${END_MS}&period=60&resource=my-function:live`,
    );

    // Assert
    expect(response.status).toBe(200);
    expect(vi.mocked(getFunctionMetrics).mock.calls[0]?.[3]).toBe('my-function:live');
  });

  it.each([
    ['a missing period', `startTime=${START_MS}&endTime=${END_MS}`],
    ['a period that is not whole minutes', `startTime=${START_MS}&endTime=${END_MS}&period=90`],
    ['an end before the start', `startTime=${END_MS}&endTime=${START_MS}&period=60`],
    ['a time that is not a number', `startTime=yesterday&endTime=${END_MS}&period=60`],
    ['too many points per metric', `startTime=0&endTime=${END_MS}&period=60`],
  ])('should refuse %s', async (_case, query) => {
    // Act
    const response = await callRoute(routes, `${FUNCTION_PATH}/metrics?${query}`);

    // Assert
    expect(response.status).toBe(400);
    expect(getFunctionMetrics).not.toHaveBeenCalled();
  });
});
