import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  createTable,
  dropTables,
  getTable,
  sendDynamodb,
  waitFor,
  waitForTableActive,
} from '../dynamodb-live-helpers.js';
import type { Backup, BackupDetail } from './backups-service.js';

describeLive('DynamoDB backups and point-in-time recovery against the live emulator', () => {
  const prefix = uniqueName('lc-ddb-bak');
  const sourceTable = `${prefix}-src`;
  const fromBackup = `${prefix}-from-backup`;
  const fromPointInTime = `${prefix}-from-pitr`;
  const backupArns: string[] = [];

  beforeAll(async () => {
    await createTable({
      name: sourceTable,
      partitionKey: { name: 'pk', type: 'S' },
      globalIndexes: [{ name: 'by-status', partitionKey: { name: 'status', type: 'S' } }],
    });
    await sendDynamodb(`/tables/${sourceTable}/items`, 'PUT', {
      item: { pk: { S: 'kept' }, status: { S: 'new' } },
      mode: 'create',
    });
  });

  afterAll(async () => {
    for (const arn of backupArns) {
      await sendDynamodb(`/backups/${encodeURIComponent(arn)}`, 'DELETE');
    }
    await dropTables([sourceTable, fromBackup, fromPointInTime]);
  });

  it('should create a backup, describe it and restore it without indexes', async () => {
    // Act
    const created = await sendDynamodb<{ backup: Backup }>('/backups', 'POST', {
      tableName: sourceTable,
      backupName: `${prefix}-nightly`,
    });
    const arn = created.body.backup.arn;
    backupArns.push(arn);
    const backup = await waitFor(
      async () =>
        (await sendDynamodb<{ backup: BackupDetail }>(`/backups/${encodeURIComponent(arn)}`)).body
          .backup,
      (current) => current.status === 'AVAILABLE',
    );
    const listed = await sendDynamodb<{ backups: Backup[] }>(`/backups?tableName=${sourceTable}`);
    const restored = await sendDynamodb(`/backups/${encodeURIComponent(arn)}/restore`, 'POST', {
      targetTableName: fromBackup,
      includeIndexes: false,
    });
    const table = await waitForTableActive(fromBackup);

    // Assert
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(backup).toMatchObject({
      name: `${prefix}-nightly`,
      tableName: sourceTable,
      partitionKey: 'pk',
      globalIndexNames: ['by-status'],
    });
    expect(listed.body.backups.map((item) => item.arn)).toContain(arn);
    expect(restored.status, JSON.stringify(restored.body)).toBe(201);
    expect(table.indexes).toEqual([]);
  });

  it('should refuse to restore over a table that exists', async () => {
    // Arrange
    const created = await sendDynamodb<{ backup: Backup }>('/backups', 'POST', {
      tableName: sourceTable,
      backupName: `${prefix}-taken`,
    });
    const arn = created.body.backup.arn;
    backupArns.push(arn);
    await waitFor(
      async () =>
        (await sendDynamodb<{ backup: BackupDetail }>(`/backups/${encodeURIComponent(arn)}`)).body
          .backup,
      (current) => current.status === 'AVAILABLE',
    );

    // Act
    const response = await sendDynamodb<{ error: { message: string } }>(
      `/backups/${encodeURIComponent(arn)}/restore`,
      'POST',
      { targetTableName: sourceTable },
    );

    // Assert
    expect(response.status, JSON.stringify(response.body)).toBe(409);
    expect(response.body.error.message).toBe(`A table named ${sourceTable} already exists.`);
  });

  it('should turn on point-in-time recovery and restore the latest restorable time', async () => {
    // Act
    const enabled = await sendDynamodb(`/tables/${sourceTable}/pitr`, 'PUT', {
      enabled: true,
      recoveryPeriodInDays: 7,
    });
    const table = await getTable(sourceTable);
    const restored = await sendDynamodb(`/tables/${sourceTable}/restore`, 'POST', {
      targetTableName: fromPointInTime,
    });
    const restoredTable = await waitForTableActive(fromPointInTime);
    const item = await sendDynamodb(`/tables/${fromPointInTime}/items/get`, 'POST', {
      key: { pk: { S: 'kept' } },
    });

    // Assert
    expect(enabled.status, JSON.stringify(enabled.body)).toBe(204);
    expect(table.pointInTimeRecovery).toMatchObject({ enabled: true, recoveryPeriodInDays: 7 });
    expect(table.pointInTimeRecovery.earliestRestorableTime).not.toBeNull();
    expect(restored.status, JSON.stringify(restored.body)).toBe(201);
    expect(restoredTable.indexes.map((index) => index.name)).toEqual(['by-status']);
    expect(item.status, JSON.stringify(item.body)).toBe(200);
  });
});
