import { describe, expect, it, vi } from 'vitest';
import { createInsightsRoutes } from './insights-routes.js';
import type { InsightsService } from './insights-service.js';

const QUERY_ID = '00000000-0000-4000-8000-000000000006';
const START_TIME = 1_796_749_629_000;
const END_TIME = 1_796_753_229_000;

function createServiceStub() {
  return {
    startQuery: vi.fn().mockResolvedValue(QUERY_ID),
    getQueryResults: vi.fn().mockResolvedValue({ id: QUERY_ID, status: 'Complete' }),
    listQueries: vi.fn().mockResolvedValue([{ id: QUERY_ID }]),
    stopQuery: vi.fn().mockResolvedValue(undefined),
  };
}

function createApp(service = createServiceStub()) {
  return { service, routes: createInsightsRoutes(service as unknown as InsightsService) };
}

async function call(
  routes: ReturnType<typeof createInsightsRoutes>,
  path: string,
  method = 'GET',
  body?: unknown,
) {
  const response = await routes.request(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

describe('Logs Insights routes', () => {
  describe('POST /queries', () => {
    it('should start the query and answer 201 with its ID', async () => {
      // Arrange
      const { service, routes } = createApp();

      // Act
      const response = await call(routes, '/queries', 'POST', {
        queryString: '  fields @timestamp, @message  ',
        logGroupNames: ['/aws/lambda/orders'],
        startTime: START_TIME,
        endTime: END_TIME,
      });

      // Assert
      expect(response).toEqual({ status: 201, body: { queryId: QUERY_ID } });
      expect(service.startQuery).toHaveBeenCalledWith({
        queryString: 'fields @timestamp, @message',
        logGroupNames: ['/aws/lambda/orders'],
        startTime: START_TIME,
        endTime: END_TIME,
      });
    });

    it('should default to no log groups for a query with its own SOURCE', async () => {
      // Arrange
      const { service, routes } = createApp();

      // Act
      await call(routes, '/queries', 'POST', {
        queryString: 'SOURCE logGroups(namePrefix: ["/aws"]) | fields @message',
        startTime: START_TIME,
        endTime: END_TIME,
      });

      // Assert
      expect(service.startQuery).toHaveBeenCalledWith(
        expect.objectContaining({ logGroupNames: [] }),
      );
    });

    it('should answer 400 for an empty query, a reversed range or more than 50 log groups', async () => {
      // Arrange
      const { service, routes } = createApp();
      const base = { queryString: 'fields @message', startTime: START_TIME, endTime: END_TIME };
      const tooManyGroups = Array.from({ length: 51 }, (_unused, index) => `group-${index}`);

      // Act
      const responses = await Promise.all([
        call(routes, '/queries', 'POST', { ...base, queryString: '   ' }),
        call(routes, '/queries', 'POST', { ...base, startTime: END_TIME, endTime: START_TIME }),
        call(routes, '/queries', 'POST', { ...base, logGroupNames: tooManyGroups }),
      ]);

      // Assert
      expect(responses.map((response) => response.status)).toEqual([400, 400, 400]);
      expect(service.startQuery).not.toHaveBeenCalled();
    });
  });

  describe('GET /queries/:id', () => {
    it('should answer the results under the query key', async () => {
      // Arrange
      const { service, routes } = createApp();

      // Act
      const response = await call(routes, `/queries/${QUERY_ID}`);

      // Assert
      expect(response).toEqual({
        status: 200,
        body: { query: { id: QUERY_ID, status: 'Complete' } },
      });
      expect(service.getQueryResults).toHaveBeenCalledWith(QUERY_ID);
    });
  });

  describe('GET /queries', () => {
    it('should answer the recent queries under a plural key', async () => {
      // Arrange
      const { routes } = createApp();

      // Act
      const response = await call(routes, '/queries');

      // Assert
      expect(response).toEqual({ status: 200, body: { queries: [{ id: QUERY_ID }] } });
    });
  });

  describe('POST /queries/:id/stop', () => {
    it('should stop the query the path names and answer 204', async () => {
      // Arrange
      const { service, routes } = createApp();

      // Act
      const response = await routes.request(`/queries/${QUERY_ID}/stop`, { method: 'POST' });

      // Assert
      expect(response.status).toBe(204);
      expect(service.stopQuery).toHaveBeenCalledWith(QUERY_ID);
    });
  });
});
