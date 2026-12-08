import { describe, expect, it, vi } from 'vitest';
import { createSqsRoutes } from './routes.js';
import type { SqsService } from './sqs-service.js';

const START_MS = 1_796_720_000_000;
const END_MS = START_MS + 3_600_000;

function setUp() {
  const service = { getMetrics: vi.fn().mockResolvedValue([]) };
  return { service, routes: createSqsRoutes(service as unknown as SqsService) };
}

describe('SQS routes', () => {
  describe('queue metrics', () => {
    it('should pass the window as dates and answer under "metrics"', async () => {
      // Arrange
      const { service, routes } = setUp();

      // Act
      const response = await routes.request(
        `/queues/orders/metrics?startTime=${START_MS}&endTime=${END_MS}&period=60`,
      );

      // Assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ metrics: [] });
      expect(service.getMetrics).toHaveBeenCalledWith('orders', {
        startTime: new Date(START_MS),
        endTime: new Date(END_MS),
        period: 60,
      });
    });

    it.each([
      ['a missing period', `startTime=${START_MS}&endTime=${END_MS}`],
      ['a period that is not whole minutes', `startTime=${START_MS}&endTime=${END_MS}&period=90`],
      ['an end before the start', `startTime=${END_MS}&endTime=${START_MS}&period=60`],
      ['a time that is not a number', `startTime=soon&endTime=${END_MS}&period=60`],
      ['too many points per metric', `startTime=0&endTime=${END_MS}&period=60`],
    ])('should refuse %s', async (_case, query) => {
      // Arrange
      const { service, routes } = setUp();

      // Act
      const response = await routes.request(`/queues/orders/metrics?${query}`);

      // Assert
      expect(response.status).toBe(400);
      expect(service.getMetrics).not.toHaveBeenCalled();
    });
  });
});
