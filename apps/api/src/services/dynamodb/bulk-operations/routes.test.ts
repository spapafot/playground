import { describe, expect, it, vi } from 'vitest';
import { createRouteTestApp, sendJson } from '../dynamodb-route-test-utils.js';
import type { BulkOperationsService } from './bulk-operations-service.js';
import { createBulkOperationsRoutes } from './routes.js';

function createTestApp() {
  const service = {
    listBulkOperations: vi.fn().mockResolvedValue([]),
    getBulkOperation: vi.fn().mockResolvedValue({ arn: 'op' }),
    startBulkPut: vi.fn().mockResolvedValue({ arn: 'op' }),
    cancelBulkOperation: vi.fn().mockResolvedValue(undefined),
  } as unknown as BulkOperationsService;
  return { app: createRouteTestApp(createBulkOperationsRoutes(service)), service };
}

const VALID_BULK_PUT = {
  tableName: 'orders',
  inputBucket: 'input-bucket',
  inputFormat: 'DYNAMODB_JSON',
  outputBucket: 'output-bucket',
  outputTypes: ['ERROR'],
};

describe('Bulk operations routes', () => {
  it('should start a bulk put with the standard tier by default', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/bulk-operations', VALID_BULK_PUT);

    // Assert
    expect(response.status).toBe(201);
    expect(service.startBulkPut).toHaveBeenCalledWith({
      ...VALID_BULK_PUT,
      compression: 'NONE',
      performanceTier: 'STANDARD',
    });
  });

  it('should reject a bulk put that reports nothing', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/bulk-operations', {
      ...VALID_BULK_PUT,
      outputTypes: [],
    });

    // Assert
    expect(response.status).toBe(400);
    expect(service.startBulkPut).not.toHaveBeenCalled();
  });

  it('should reject Amazon Ion input, which the emulator does not support', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/bulk-operations', {
      ...VALID_BULK_PUT,
      inputFormat: 'ION',
    });

    // Assert
    expect(response.status).toBe(400);
    expect(service.startBulkPut).not.toHaveBeenCalled();
  });

  it('should reject a write limit below the 1024 units DynamoDB accepts', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/bulk-operations', {
      ...VALID_BULK_PUT,
      maxWriteRequestUnits: 1023,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(service.startBulkPut).not.toHaveBeenCalled();
  });

  it('should cancel an operation by its encoded ARN', async () => {
    // Arrange
    const { app, service } = createTestApp();
    const arn = 'arn:aws:dynamodb:us-east-1:000000000000:bulk-operation/01-abc';

    // Act
    const response = await app.request(`/bulk-operations/${encodeURIComponent(arn)}/cancel`, {
      method: 'POST',
    });

    // Assert
    expect(response.status).toBe(204);
    expect(service.cancelBulkOperation).toHaveBeenCalledWith(arn);
  });
});
