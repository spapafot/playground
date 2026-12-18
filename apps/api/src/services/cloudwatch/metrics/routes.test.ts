import { describe, expect, it, vi } from 'vitest';
import type { MetricsService } from './metrics-service.js';
import { createMetricsRoutes } from './routes.js';

const START = '2026-11-15T07:00:00.000Z';
const END = '2026-11-15T08:00:00.000Z';

const query = {
  id: 'm0',
  namespace: 'Playground/orders',
  metricName: 'Latency',
  dimensions: [],
  stat: 'p99',
  period: 300,
};

function createApp() {
  const service = {
    listMetrics: vi.fn().mockResolvedValue([{ namespace: 'A', metricName: 'B', dimensions: [] }]),
    getMetricData: vi.fn().mockResolvedValue([{ id: 'm0', label: 'Latency', points: [] }]),
    getMetricUnits: vi.fn().mockResolvedValue(['Milliseconds']),
  };
  return { service, routes: createMetricsRoutes(service as unknown as MetricsService) };
}

function postMetricData(routes: ReturnType<typeof createMetricsRoutes>, body: unknown) {
  return routes.request('/metric-data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('CloudWatch metrics routes', () => {
  it('should list the metrics of a namespace under a plural key', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await routes.request('/metrics?namespace=Playground%2Forders');

    // Assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      metrics: [{ namespace: 'A', metricName: 'B', dimensions: [] }],
    });
    expect(service.listMetrics).toHaveBeenCalledWith('Playground/orders');
  });

  it('should pass the time window as dates and answer the series under "results"', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await postMetricData(routes, {
      startTime: START,
      endTime: END,
      queries: [query],
    });

    // Assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      results: [{ id: 'm0', label: 'Latency', points: [] }],
    });
    expect(service.getMetricData).toHaveBeenCalledWith({
      startTime: new Date(START),
      endTime: new Date(END),
      queries: [query],
    });
  });

  it.each([
    ['an unknown statistic', { stat: 'Avg' }, 'queries.0.stat'],
    ['a period the emulator rejects', { period: 7 }, 'queries.0.period'],
    ['an id that starts with a capital', { id: 'M0' }, 'queries.0.id'],
  ])('should reject %s', async (_case, change, path) => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await postMetricData(routes, {
      startTime: START,
      endTime: END,
      queries: [{ ...query, ...change }],
    });

    // Assert
    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).toContain(path);
    expect(service.getMetricData).not.toHaveBeenCalled();
  });

  it('should pass math, search and Metrics Insights expressions through', async () => {
    // Arrange
    const { routes, service } = createApp();
    const queries = [
      { ...query, returnData: false },
      { id: 'e1', expression: 'm0 * 2' },
      { id: 'q1', expression: 'SELECT AVG(Latency) FROM "Playground/orders"', period: 300 },
    ];

    // Act
    const response = await postMetricData(routes, { startTime: START, endTime: END, queries });

    // Assert
    expect(response.status).toBe(200);
    expect(service.getMetricData).toHaveBeenCalledWith(expect.objectContaining({ queries }));
  });

  it.each([
    ['two queries with one id', [query, { id: 'm0', expression: 'm0 * 2' }]],
    ['only queries that return no data', [{ ...query, returnData: false }]],
    ['an empty expression', [{ id: 'e1', expression: '  ' }]],
  ])('should reject %s', async (_case, queries) => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await postMetricData(routes, { startTime: START, endTime: END, queries });

    // Assert
    expect(response.status).toBe(400);
    expect(service.getMetricData).not.toHaveBeenCalled();
  });

  it('should reject a window that ends before it starts', async () => {
    const { routes } = createApp();

    const response = await postMetricData(routes, {
      startTime: END,
      endTime: START,
      queries: [query],
    });

    expect(response.status).toBe(400);
  });

  it('should answer the units of the metrics under "units"', async () => {
    // Arrange
    const { routes, service } = createApp();
    const metric = { namespace: 'Playground/orders', metricName: 'Latency', dimensions: [] };

    // Act
    const response = await routes.request('/metric-units', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ startTime: START, endTime: END, metrics: [metric] }),
    });

    // Assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ units: ['Milliseconds'] });
    expect(service.getMetricUnits).toHaveBeenCalledWith({
      startTime: new Date(START),
      endTime: new Date(END),
      metrics: [metric],
    });
  });
});
