import { describe, expect, it, vi } from 'vitest';
import { createRouteTestApp, sendJson } from '../dynamodb-route-test-utils.js';
import type { BackupsService } from './backups-service.js';
import { createBackupsRoutes } from './routes.js';

const BACKUP_ARN = 'arn:aws:dynamodb:us-east-1:000000000000:table/orders/backup/01-abc';

function createTestApp() {
  const service = {
    listBackups: vi.fn().mockResolvedValue([]),
    createBackup: vi.fn().mockResolvedValue({ arn: BACKUP_ARN }),
    getBackup: vi.fn().mockResolvedValue({ arn: BACKUP_ARN }),
    deleteBackup: vi.fn().mockResolvedValue(undefined),
    restoreFromBackup: vi.fn().mockResolvedValue(undefined),
    restoreToPointInTime: vi.fn().mockResolvedValue(undefined),
    updatePointInTimeRecovery: vi.fn().mockResolvedValue(undefined),
  } as unknown as BackupsService;
  return { app: createRouteTestApp(createBackupsRoutes(service)), service };
}

describe('Backups routes', () => {
  it('should list the backups of one table', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await app.request('/backups?tableName=orders');

    // Assert
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ backups: [] });
    expect(service.listBackups).toHaveBeenCalledWith('orders');
  });

  it('should take the backup ARN from an encoded path segment', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await app.request(`/backups/${encodeURIComponent(BACKUP_ARN)}`, {
      method: 'DELETE',
    });

    // Assert
    expect(response.status).toBe(204);
    expect(service.deleteBackup).toHaveBeenCalledWith(BACKUP_ARN);
  });

  it('should reject a backup name with spaces', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/backups', {
      tableName: 'orders',
      backupName: 'my backup',
    });

    // Assert
    expect(response.status).toBe(400);
    expect(service.createBackup).not.toHaveBeenCalled();
  });

  it('should restore a backup with the defaults filled in', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(
      app,
      'POST',
      `/backups/${encodeURIComponent(BACKUP_ARN)}/restore`,
      { targetTableName: 'orders-restored' },
    );

    // Assert
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ name: 'orders-restored' });
    expect(service.restoreFromBackup).toHaveBeenCalledWith(BACKUP_ARN, {
      targetTableName: 'orders-restored',
      includeIndexes: true,
      encryption: { type: 'AWS_OWNED' },
    });
  });

  it('should reject a provisioned restore without capacity', async () => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'POST', '/tables/orders/restore', {
      targetTableName: 'orders-restored',
      billingMode: 'PROVISIONED',
    });

    // Assert
    expect(response.status).toBe(400);
    expect(service.restoreToPointInTime).not.toHaveBeenCalled();
  });

  it('should restore to a point in time', async () => {
    // Arrange
    const { app, service } = createTestApp();
    const restoreDateTime = '2026-12-18T10:00:00.000Z';

    // Act
    const response = await sendJson(app, 'POST', '/tables/orders/restore', {
      targetTableName: 'orders-restored',
      restoreDateTime,
    });

    // Assert
    expect(response.status).toBe(201);
    expect(service.restoreToPointInTime).toHaveBeenCalledWith(
      'orders',
      expect.objectContaining({ targetTableName: 'orders-restored', restoreDateTime }),
    );
  });

  it.each([0, 36])('should reject a recovery period of %i days', async (days) => {
    // Arrange
    const { app, service } = createTestApp();

    // Act
    const response = await sendJson(app, 'PUT', '/tables/orders/pitr', {
      enabled: true,
      recoveryPeriodInDays: days,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(service.updatePointInTimeRecovery).not.toHaveBeenCalled();
  });
});
