import { describe, expect, it, vi } from 'vitest';
import { createRouteTestApp, sendJson } from '../dynamodb-route-test-utils.js';
import type { ExportsService } from './exports-service.js';
import { createExportsRoutes } from './routes.js';

function createTestApp() {
  const service = {
    listExports: vi.fn().mockResolvedValue([]),
    getExport: vi.fn().mockResolvedValue({ arn: 'export-arn' }),
    exportTable: vi.fn().mockResolvedValue({ arn: 'export-arn' }),
  } as unknown as ExportsService;
  return { app: createRouteTestApp(createExportsRoutes(service)), service };
}

describe('Exports routes', () => {
  it('should start a full export with S3 managed encryption by default', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/exports', {
      tableName: 'orders',
      s3Bucket: 'exports-bucket',
      format: 'DYNAMODB_JSON',
    });

    // Assert
    expect(response.status).toBe(201);
    expect(service.exportTable).toHaveBeenCalledWith({
      tableName: 'orders',
      s3Bucket: 'exports-bucket',
      format: 'DYNAMODB_JSON',
      type: 'FULL_EXPORT',
      sseAlgorithm: 'AES256',
    });
  });

  it.each([
    ['an invalid bucket name', { s3Bucket: 'Bad_Bucket' }],
    ['an incremental export without its period', { type: 'INCREMENTAL_EXPORT' }],
    ['SSE-KMS without a key', { sseAlgorithm: 'KMS' }],
    [
      'a period that ends before it starts',
      {
        type: 'INCREMENTAL_EXPORT',
        incremental: {
          fromTime: '2026-12-18T10:00:00.000Z',
          toTime: '2026-12-18T09:00:00.000Z',
          viewType: 'NEW_IMAGE',
        },
      },
    ],
  ])('should reject %s', async (_case, changes) => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/exports', {
      tableName: 'orders',
      s3Bucket: 'exports-bucket',
      format: 'DYNAMODB_JSON',
      ...changes,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(service.exportTable).not.toHaveBeenCalled();
  });

  it('should describe one export by its encoded ARN', async () => {
    // Arrange
    const { app, service } = createTestApp();
    const arn = 'arn:aws:dynamodb:us-east-1:000000000000:table/orders/export/01-abc';

    // Act
    const response = await app.request(`/exports/${encodeURIComponent(arn)}`);

    // Assert
    expect(response.status).toBe(200);
    expect(service.getExport).toHaveBeenCalledWith(arn);
  });
});
