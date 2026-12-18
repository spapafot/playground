import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import {
  billingModeSchema,
  capacitySchema,
  encryptionSchema,
  resourceNameSchema,
} from '../tables/table-schemas.js';
import type { BackupsService } from './backups-service.js';

const MAX_BACKUP_NAME_LENGTH = 255;
const MIN_RECOVERY_DAYS = 1;
const MAX_RECOVERY_DAYS = 35;

const listBackupsQuery = z.object({ tableName: resourceNameSchema.optional() });

const createBackupSchema = z.object({
  tableName: resourceNameSchema,
  backupName: resourceNameSchema.max(MAX_BACKUP_NAME_LENGTH),
});

const restoreOptionsSchema = z
  .object({
    targetTableName: resourceNameSchema,
    includeIndexes: z.boolean().default(true),
    encryption: encryptionSchema.default({ type: 'AWS_OWNED' }),
    billingMode: billingModeSchema.optional(),
    readCapacity: capacitySchema.optional(),
    writeCapacity: capacitySchema.optional(),
  })
  .refine(
    (input) =>
      input.billingMode !== 'PROVISIONED' ||
      (input.readCapacity !== undefined && input.writeCapacity !== undefined),
    { message: 'Provisioned capacity needs readCapacity and writeCapacity' },
  );

const pointInTimeRestoreSchema = restoreOptionsSchema.and(
  z.object({ restoreDateTime: z.iso.datetime({ offset: true }).optional() }),
);

const pointInTimeRecoverySchema = z.object({
  enabled: z.boolean(),
  recoveryPeriodInDays: z.number().int().min(MIN_RECOVERY_DAYS).max(MAX_RECOVERY_DAYS).optional(),
});

/** On-demand backups (/backups), point-in-time recovery and restores (/tables/:name/...). */
export function createBackupsRoutes(service: BackupsService): Hono {
  return new Hono()
    .get('/backups', validate('query', listBackupsQuery), async (context) =>
      context.json({ backups: await service.listBackups(context.req.valid('query').tableName) }),
    )
    .post('/backups', validate('json', createBackupSchema), async (context) => {
      const { tableName, backupName } = context.req.valid('json');
      return context.json({ backup: await service.createBackup(tableName, backupName) }, 201);
    })
    .get('/backups/:arn', async (context) =>
      context.json({ backup: await service.getBackup(context.req.param('arn')) }),
    )
    .delete('/backups/:arn', async (context) => {
      await service.deleteBackup(context.req.param('arn'));
      return context.body(null, 204);
    })
    .post('/backups/:arn/restore', validate('json', restoreOptionsSchema), async (context) => {
      const options = context.req.valid('json');
      await service.restoreFromBackup(context.req.param('arn'), options);
      return context.json({ name: options.targetTableName }, 201);
    })
    .put('/tables/:name/pitr', validate('json', pointInTimeRecoverySchema), async (context) => {
      await service.updatePointInTimeRecovery(context.req.param('name'), context.req.valid('json'));
      return context.body(null, 204);
    })
    .post('/tables/:name/restore', validate('json', pointInTimeRestoreSchema), async (context) => {
      const input = context.req.valid('json');
      await service.restoreToPointInTime(context.req.param('name'), input);
      return context.json({ name: input.targetTableName }, 201);
    });
}
