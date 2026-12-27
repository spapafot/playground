import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { LightsailContext } from '../lightsail-context.js';
import { resourceNameSchema, snapshotTimeSchema } from '../lightsail-schemas.js';
import {
  AUTO_SNAPSHOT_COLLECTIONS,
  deleteAutoSnapshot,
  keepAutoSnapshot,
  listAutoSnapshots,
  setAutoSnapshot,
} from './auto-snapshots-service.js';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const autoSnapshotSchema = z.object({
  enabled: z.boolean(),
  snapshotTimeOfDay: snapshotTimeSchema.optional(),
  /** The setting that the page showed. */
  loaded: z.object({ enabled: z.boolean(), snapshotTimeOfDay: z.string().nullable() }).optional(),
});

const autoSnapshotParamSchema = z.object({
  name: z.string().min(1),
  date: z.string().regex(DATE_PATTERN, 'Use a date like 2026-12-27'),
});

const keepSnapshotSchema = z.object({ snapshotName: resourceNameSchema });

/** The automatic snapshots of instances and of disks, which work the same way. */
export function createAutoSnapshotsRoutes(context: LightsailContext): Hono {
  const routes = new Hono();
  for (const collection of AUTO_SNAPSHOT_COLLECTIONS) {
    routes
      .get(`/${collection}/:name/auto-snapshots`, async (c) =>
        c.json({ autoSnapshots: await listAutoSnapshots(context, c.req.param('name')) }),
      )
      .put(
        `/${collection}/:name/auto-snapshot`,
        validate('json', autoSnapshotSchema),
        async (c) => {
          await setAutoSnapshot(context, collection, c.req.param('name'), c.req.valid('json'));
          return c.body(null, 204);
        },
      )
      .delete(
        `/${collection}/:name/auto-snapshots/:date`,
        validate('param', autoSnapshotParamSchema),
        async (c) => {
          const { name, date } = c.req.valid('param');
          await deleteAutoSnapshot(context, name, date);
          return c.body(null, 204);
        },
      )
      .post(
        `/${collection}/:name/auto-snapshots/:date/keep`,
        validate('param', autoSnapshotParamSchema),
        validate('json', keepSnapshotSchema),
        async (c) => {
          const { name, date } = c.req.valid('param');
          await keepAutoSnapshot(context, name, date, c.req.valid('json').snapshotName);
          return c.body(null, 204);
        },
      );
  }
  return routes;
}
