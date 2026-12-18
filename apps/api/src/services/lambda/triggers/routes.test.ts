import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callRoute, createTestLambdaContext } from '../lambda-test-context.js';
import {
  createEventSourceMapping,
  listAllEventSourceMappings,
  listEventSourceMappings,
  listEventSourceMappingsForSource,
} from './event-source-mappings-service.js';
import { createTriggersRoutes } from './routes.js';

vi.mock('./event-source-mappings-service.js');

const FUNCTION_PATH = '/functions/my-function';
const context = createTestLambdaContext();
const routes = createTriggersRoutes(context);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(createEventSourceMapping).mockResolvedValue({ uuid: 'uuid-1' } as never);
  vi.mocked(listEventSourceMappingsForSource).mockResolvedValue([{ uuid: 'uuid-1' }] as never);
});

describe('Lambda event source mapping routes', () => {
  it('should create an event source mapping with 201', async () => {
    const response = await callRoute(routes, `${FUNCTION_PATH}/event-source-mappings`, 'POST', {
      eventSourceArn: 'arn:aws:sqs:us-east-1:000000000000:my-queue',
      enabled: false,
      batchSize: 10,
    });

    expect(response).toEqual({ status: 201, body: { eventSourceMapping: { uuid: 'uuid-1' } } });
  });

  it('should list the mappings of one event source', async () => {
    const queueArn = 'arn:aws:sqs:us-east-1:000000000000:my-queue';

    const response = await callRoute(
      routes,
      `/event-source-mappings?eventSourceArn=${encodeURIComponent(queueArn)}`,
    );

    expect(response).toEqual({
      status: 200,
      body: { eventSourceMappings: [{ uuid: 'uuid-1' }] },
    });
    expect(listEventSourceMappingsForSource).toHaveBeenCalledWith(context, queueArn);
  });

  it('should list every mapping without an event source', async () => {
    vi.mocked(listAllEventSourceMappings).mockResolvedValue([{ uuid: 'uuid-2' }] as never);

    const response = await callRoute(routes, '/event-source-mappings');

    expect(response.body).toEqual({ eventSourceMappings: [{ uuid: 'uuid-2' }] });
  });

  it('should refuse a record age below one minute', async () => {
    const response = await callRoute(routes, '/event-source-mappings/uuid-1', 'PATCH', {
      maximumRecordAgeInSeconds: 30,
    });

    expect(response.status).toBe(400);
  });

  it('should refuse an event source that is not an ARN', async () => {
    const response = await callRoute(routes, '/event-source-mappings?eventSourceArn=my-queue');

    expect(response.status).toBe(400);
    expect(listEventSourceMappingsForSource).not.toHaveBeenCalled();
  });

  it('should list and create the mappings of a version with ?qualifier=', async () => {
    // Arrange
    vi.mocked(listEventSourceMappings).mockResolvedValue([]);

    // Act
    await callRoute(routes, `${FUNCTION_PATH}/event-source-mappings?qualifier=1`);
    await callRoute(routes, `${FUNCTION_PATH}/event-source-mappings?qualifier=1`, 'POST', {
      eventSourceArn: 'arn:aws:sqs:us-east-1:000000000000:my-queue',
      enabled: true,
      batchSize: 10,
    });

    // Assert
    expect(listEventSourceMappings).toHaveBeenCalledWith(context, 'my-function:1');
    expect(vi.mocked(createEventSourceMapping).mock.calls[0]?.[1]).toBe('my-function:1');
  });
});
