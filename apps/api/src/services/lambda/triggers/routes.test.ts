import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callRoute, createTestLambdaContext } from '../lambda-test-context.js';
import {
  createEventSourceMapping,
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

  it('should refuse an event source that is not an ARN', async () => {
    const response = await callRoute(routes, '/event-source-mappings?eventSourceArn=my-queue');

    expect(response.status).toBe(400);
    expect(listEventSourceMappingsForSource).not.toHaveBeenCalled();
  });
});
