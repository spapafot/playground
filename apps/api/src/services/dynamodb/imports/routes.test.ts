import { describe, expect, it, vi } from 'vitest';
import { createRouteTestApp, sendJson } from '../dynamodb-route-test-utils.js';
import type { ImportsService } from './imports-service.js';
import { createImportsRoutes } from './routes.js';

function createTestApp() {
  const service = {
    listImports: vi.fn().mockResolvedValue([]),
    getImport: vi.fn().mockResolvedValue({ arn: 'import-arn' }),
    importTable: vi.fn().mockResolvedValue({ arn: 'import-arn' }),
  } as unknown as ImportsService;
  return { app: createRouteTestApp(createImportsRoutes(service)), service };
}

const VALID_IMPORT = {
  s3Bucket: 'imports-bucket',
  format: 'CSV',
  table: { name: 'imported', partitionKey: { name: 'pk', type: 'S' } },
};

describe('Imports routes', () => {
  it('should start an import with the table defaults filled in', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/imports', VALID_IMPORT);

    // Assert
    expect(response.status).toBe(201);
    expect(service.importTable).toHaveBeenCalledWith({
      s3Bucket: 'imports-bucket',
      format: 'CSV',
      compression: 'NONE',
      table: {
        name: 'imported',
        partitionKey: { name: 'pk', type: 'S' },
        billingMode: 'PAY_PER_REQUEST',
        globalIndexes: [],
        encryption: { type: 'AWS_OWNED' },
      },
    });
  });

  it.each([
    ['an unsupported delimiter', { csvDelimiter: '#' }],
    ['an unknown format', { format: 'XML' }],
    ['Amazon Ion input, which the emulator does not support', { format: 'ION' }],
    [
      'a provisioned table without capacity',
      { table: { ...VALID_IMPORT.table, billingMode: 'PROVISIONED' } },
    ],
  ])('should reject %s', async (_case, changes) => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/imports', { ...VALID_IMPORT, ...changes });

    // Assert
    expect(response.status).toBe(400);
    expect(service.importTable).not.toHaveBeenCalled();
  });
});
