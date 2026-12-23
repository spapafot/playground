import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { snapshotIdSchema } from '../volumes/ebs-schemas.js';
import { LOCK_MODES, createSnapshotSettingsService } from './snapshot-settings-service.js';

const MAX_SHARED_ACCOUNTS = 500;
const ACCOUNT_ID_PATTERN = /^\d{12}$/;
// The limits of LockSnapshot
const MAX_LOCK_DAYS = 36_500;
const MAX_COOL_OFF_HOURS = 72;
// The limit of RestoreSnapshotTier
const MAX_TEMPORARY_RESTORE_DAYS = 180;
const MAX_ZONES = 10;
const HTTP_NO_CONTENT = 204;

const snapshotParam = z.object({ snapshotId: snapshotIdSchema });

const accountIdsSchema = z
  .array(z.string().regex(ACCOUNT_ID_PATTERN, 'Expected a 12-digit account ID'))
  .max(MAX_SHARED_ACCOUNTS)
  .refine((ids) => new Set(ids).size === ids.length, { message: 'Account IDs must be unique' })
  .default([]);
const permissionChangesSchema = z.object({
  /** Left out when it stays as it is. */
  public: z.boolean().optional(),
  addedAccountIds: accountIdsSchema,
  removedAccountIds: accountIdsSchema,
});

const lockSchema = z
  .object({
    mode: z.enum(LOCK_MODES),
    durationDays: z.number().int().min(1).max(MAX_LOCK_DAYS).optional(),
    expirationDate: z.iso.datetime().optional(),
    coolOffHours: z.number().int().min(1).max(MAX_COOL_OFF_HOURS).optional(),
  })
  .refine((lock) => (lock.durationDays === undefined) !== (lock.expirationDate === undefined), {
    message: 'Give either durationDays or expirationDate',
  })
  .refine((lock) => lock.mode === 'compliance' || lock.coolOffHours === undefined, {
    message: 'Only a compliance lock has a cooling-off period',
  });

const zonesSchema = z.array(z.string().min(1)).max(MAX_ZONES).default([]);
const fastRestoreChangesSchema = z.object({
  enabledZones: zonesSchema,
  disabledZones: zonesSchema,
});

const restoreSchema = z.object({
  /** Leave out for a permanent restore. */
  temporaryDays: z.number().int().min(1).max(MAX_TEMPORARY_RESTORE_DAYS).optional(),
});

/** Sharing, lock, fast restore and storage tier of one snapshot, under /:snapshotId. */
export function createSnapshotSettingsRoutes(clients: Ec2Context) {
  const service = createSnapshotSettingsService(clients.ec2);
  return new Hono()
    .get('/:snapshotId/permissions', validate('param', snapshotParam), async (context) =>
      context.json({
        permissions: await service.getPermissions(context.req.valid('param').snapshotId),
      }),
    )
    .patch(
      '/:snapshotId/permissions',
      validate('param', snapshotParam),
      validate('json', permissionChangesSchema),
      async (context) => {
        await service.changePermissions(
          context.req.valid('param').snapshotId,
          context.req.valid('json'),
        );
        return context.body(null, HTTP_NO_CONTENT);
      },
    )
    .get('/:snapshotId/lock', validate('param', snapshotParam), async (context) =>
      context.json({ lock: await service.getLock(context.req.valid('param').snapshotId) }),
    )
    .put(
      '/:snapshotId/lock',
      validate('param', snapshotParam),
      validate('json', lockSchema),
      async (context) => {
        await service.lockSnapshot(
          context.req.valid('param').snapshotId,
          context.req.valid('json'),
        );
        return context.body(null, HTTP_NO_CONTENT);
      },
    )
    .delete('/:snapshotId/lock', validate('param', snapshotParam), async (context) => {
      await service.unlockSnapshot(context.req.valid('param').snapshotId);
      return context.body(null, HTTP_NO_CONTENT);
    })
    .get('/:snapshotId/fast-restores', validate('param', snapshotParam), async (context) =>
      context.json({
        fastRestores: await service.listFastRestores(context.req.valid('param').snapshotId),
      }),
    )
    .patch(
      '/:snapshotId/fast-restores',
      validate('param', snapshotParam),
      validate('json', fastRestoreChangesSchema),
      async (context) => {
        await service.changeFastRestores(
          context.req.valid('param').snapshotId,
          context.req.valid('json'),
        );
        return context.body(null, HTTP_NO_CONTENT);
      },
    )
    .post('/:snapshotId/archive', validate('param', snapshotParam), async (context) => {
      await service.archiveSnapshot(context.req.valid('param').snapshotId);
      return context.body(null, HTTP_NO_CONTENT);
    })
    .post(
      '/:snapshotId/restore',
      validate('param', snapshotParam),
      validate('json', restoreSchema),
      async (context) => {
        await service.restoreSnapshot(
          context.req.valid('param').snapshotId,
          context.req.valid('json').temporaryDays,
        );
        return context.body(null, HTTP_NO_CONTENT);
      },
    );
}
