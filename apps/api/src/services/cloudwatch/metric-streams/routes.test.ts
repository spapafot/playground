import { describe, expect, it, vi } from 'vitest';
import type { MetricStreamsService } from './metric-streams-service.js';
import { createMetricStreamsRoutes } from './routes.js';

const ACCOUNT = '000000000000';
const settings = {
  firehoseArn: `arn:aws:firehose:us-east-1:${ACCOUNT}:deliverystream/metrics`,
  role: { roleArn: `arn:aws:iam::${ACCOUNT}:role/metric-stream` },
  outputFormat: 'json',
  filterMode: 'all',
  filters: [],
  additionalStatistics: [],
};

function createApp() {
  const service = {
    listStreams: vi.fn().mockResolvedValue([{ name: 'all-metrics' }]),
    getStream: vi.fn().mockResolvedValue({ name: 'all-metrics' }),
    createStream: vi.fn().mockResolvedValue({ name: 'all-metrics' }),
    updateStream: vi.fn().mockResolvedValue({ name: 'all-metrics' }),
    deleteStream: vi.fn().mockResolvedValue(undefined),
    setRunning: vi.fn().mockResolvedValue(undefined),
    setTags: vi.fn().mockResolvedValue(undefined),
  };
  return { service, routes: createMetricStreamsRoutes(service as unknown as MetricStreamsService) };
}

function send(
  routes: ReturnType<typeof createMetricStreamsRoutes>,
  path: string,
  method: string,
  body?: unknown,
) {
  return routes.request(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe('metric stream routes', () => {
  it('should list streams under a plural key', async () => {
    // Arrange
    const { routes } = createApp();

    // Act
    const response = await send(routes, '/metric-streams', 'GET');

    // Assert
    expect(await response.json()).toEqual({ streams: [{ name: 'all-metrics' }] });
  });

  it('should create a stream and answer 201', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await send(routes, '/metric-streams', 'POST', {
      ...settings,
      name: 'all-metrics',
      tags: { team: 'a' },
    });

    // Assert
    expect(response.status).toBe(201);
    expect(service.createStream).toHaveBeenCalledWith({
      ...settings,
      name: 'all-metrics',
      tags: { team: 'a' },
    });
  });

  it.each([
    ['a name with a space', { name: 'all metrics' }],
    ['a destination that is not a Firehose stream', { firehoseArn: 'arn:aws:kinesis:x' }],
    ['a role that is not an IAM role ARN', { role: { roleArn: 'metric-stream' } }],
    ['a new role name with a space', { role: { newRoleName: 'metric stream' } }],
    ['an unknown output format', { outputFormat: 'csv' }],
    ['namespace filters without a namespace', { filterMode: 'include', filters: [] }],
    [
      'a statistic that is not an extended statistic',
      {
        additionalStatistics: [
          { namespace: 'AWS/Lambda', metricName: 'Duration', statistics: ['Average'] },
        ],
      },
    ],
  ])('should reject %s', async (_case, change) => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await send(routes, '/metric-streams', 'POST', {
      ...settings,
      name: 'all-metrics',
      ...change,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(service.createStream).not.toHaveBeenCalled();
  });

  it('should create a stream with a new role by its name', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await send(routes, '/metric-streams', 'POST', {
      ...settings,
      role: { newRoleName: 'MetricStreams-all-metrics' },
      name: 'all-metrics',
    });

    // Assert
    expect(response.status).toBe(201);
    expect(service.createStream).toHaveBeenCalledWith(
      expect.objectContaining({ role: { newRoleName: 'MetricStreams-all-metrics' } }),
    );
  });

  it('should update a stream by the name in the path', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await send(routes, '/metric-streams/all-metrics', 'PUT', {
      ...settings,
      loaded: { ...settings, outputFormat: 'opentelemetry1.0' },
    });

    // Assert
    expect(response.status).toBe(200);
    expect(service.updateStream).toHaveBeenCalledWith('all-metrics', settings, {
      ...settings,
      outputFormat: 'opentelemetry1.0',
    });
  });

  it('should start and stop a stream and replace its tags', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const stopped = await send(routes, '/metric-streams/all-metrics/state', 'PUT', {
      running: false,
    });
    const tagged = await send(routes, '/metric-streams/all-metrics/tags', 'PUT', {
      tags: { env: 'dev' },
    });

    // Assert
    expect(stopped.status).toBe(204);
    expect(service.setRunning).toHaveBeenCalledWith('all-metrics', false);
    expect(tagged.status).toBe(204);
    expect(service.setTags).toHaveBeenCalledWith('all-metrics', { tags: { env: 'dev' } });
  });
});
