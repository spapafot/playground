import { describe, expect, it, vi } from 'vitest';
import { createSqsRoutes } from './routes.js';
import type { SqsService } from './sqs-service.js';

const START_MS = 1_796_720_000_000;
const END_MS = START_MS + 3_600_000;

function setUp() {
  const service = {
    getMetrics: vi.fn().mockResolvedValue([]),
    startMoveTask: vi.fn().mockResolvedValue('handle-1'),
    cancelMoveTask: vi.fn().mockResolvedValue(2),
  };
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

  describe('message move tasks', () => {
    function post(path: string, body: unknown): [string, RequestInit] {
      return [
        path,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      ];
    }

    it('should start a redrive to a custom destination', async () => {
      // Arrange
      const { service, routes } = setUp();
      const input = {
        destinationArn: 'arn:aws:sqs:us-east-1:000000000000:orders',
        maxMessagesPerSecond: 5,
      };

      // Act
      const response = await routes.request(
        ...post('/queues/orders-dlq/message-move-tasks', input),
      );

      // Assert
      expect(response.status).toBe(201);
      expect(await response.json()).toEqual({ taskHandle: 'handle-1' });
      expect(service.startMoveTask).toHaveBeenCalledWith('orders-dlq', input);
    });

    it.each([
      ['a rate over 500', { maxMessagesPerSecond: 501 }],
      ['a rate of 0', { maxMessagesPerSecond: 0 }],
      ['a destination that is not an ARN', { destinationArn: 'orders' }],
    ])('should refuse %s', async (_case, body) => {
      // Arrange
      const { service, routes } = setUp();

      // Act
      const response = await routes.request(...post('/queues/orders-dlq/message-move-tasks', body));

      // Assert
      expect(response.status).toBe(400);
      expect(service.startMoveTask).not.toHaveBeenCalled();
    });

    it('should cancel a task by its handle', async () => {
      // Arrange
      const { service, routes } = setUp();

      // Act
      const response = await routes.request(
        ...post('/queues/orders-dlq/message-move-tasks/cancel', { taskHandle: 'handle-1' }),
      );

      // Assert
      expect(await response.json()).toEqual({ messagesMoved: 2 });
      expect(service.cancelMoveTask).toHaveBeenCalledWith('handle-1');
    });
  });
});
