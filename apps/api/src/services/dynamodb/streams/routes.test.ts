import { describe, expect, it, vi } from 'vitest';
import { createRouteTestApp, sendJson } from '../dynamodb-route-test-utils.js';
import { createStreamsRoutes } from './routes.js';
import type { StreamsService } from './streams-service.js';

const STREAM_ARN = 'arn:aws:kinesis:us-east-1:000000000000:stream/orders-changes';

function createTestApp() {
  const service = {
    listKinesisDestinations: vi.fn().mockResolvedValue([]),
    enableKinesisDestination: vi.fn().mockResolvedValue(undefined),
    updateKinesisDestination: vi.fn().mockResolvedValue(undefined),
    disableKinesisDestination: vi.fn().mockResolvedValue(undefined),
  } as unknown as StreamsService;
  return { app: createRouteTestApp(createStreamsRoutes(service)), service };
}

describe('Streams routes', () => {
  it('should turn on a Kinesis destination with millisecond precision by default', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/tables/orders/kinesis-destinations', {
      streamArn: STREAM_ARN,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(service.enableKinesisDestination).toHaveBeenCalledWith(
      'orders',
      STREAM_ARN,
      'MILLISECOND',
    );
  });

  it('should reject an ARN that is not a Kinesis data stream', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/tables/orders/kinesis-destinations', {
      streamArn: 'arn:aws:sqs:us-east-1:000000000000:queue',
    });

    // Assert
    expect(response.status).toBe(400);
    expect(service.enableKinesisDestination).not.toHaveBeenCalled();
  });

  it('should turn off a destination', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/tables/orders/kinesis-destinations/disable', {
      streamArn: STREAM_ARN,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(service.disableKinesisDestination).toHaveBeenCalledWith('orders', STREAM_ARN);
  });
});
