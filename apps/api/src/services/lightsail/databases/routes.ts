import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { LightsailContext } from '../lightsail-context.js';
import { resourceNameSchema, tagsInputSchema } from '../lightsail-schemas.js';
import {
  createDatabaseSnapshot,
  deleteDatabaseSnapshot,
  getDatabaseSnapshot,
  listDatabaseSnapshots,
} from './database-snapshots-service.js';
import {
  type CreateDatabaseFromSnapshotInput,
  type CreateDatabaseInput,
  createDatabase,
  createDatabaseFromSnapshot,
  deleteDatabase,
  getDatabase,
  getLogEvents,
  getMasterPassword,
  listDatabaseEvents,
  listDatabases,
  listLogStreams,
  rebootDatabase,
  startDatabase,
  stopDatabase,
  updateDatabase,
} from './databases-service.js';

const MAX_ID_LENGTH = 128;
const MAX_LOG_STREAM_NAME_LENGTH = 512;
const MAX_TOKEN_LENGTH = 1024;
const ZONE_PATTERN = /^[a-z]{2}(-[a-z]+)+-\d+[a-z]$/;
// Both engines: a letter first, then letters, digits and underscores. The emulator checks the
// lengths per engine (MySQL user names 1 to 16, PostgreSQL 1 to 63; database names up to 64)
const MASTER_NAME_PATTERN = /^[A-Za-z]\w*$/;
const MAX_MASTER_USERNAME_LENGTH = 63;
const MAX_MASTER_DATABASE_NAME_LENGTH = 64;
// MySQL takes 8 to 41 characters and PostgreSQL 8 to 128; the emulator refuses the rest per engine
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
// Printable ASCII without a space, '/', '"' or '@', which Lightsail refuses in passwords
const PASSWORD_PATTERN = /^[\x21\x23-\x2e\x30-\x3f\x41-\x7e]+$/;
const BACKUP_WINDOW_PATTERN = /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/;
const DAY_TIME = '(mon|tue|wed|thu|fri|sat|sun):([01]\\d|2[0-3]):[0-5]\\d';
const MAINTENANCE_WINDOW_PATTERN = new RegExp(`^${DAY_TIME}-${DAY_TIME}$`, 'i');

const masterPasswordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH)
  .max(MAX_PASSWORD_LENGTH)
  .regex(PASSWORD_PATTERN, 'Use printable ASCII characters other than a space, /, " and @');

const masterUsernameSchema = z
  .string()
  .min(1)
  .max(MAX_MASTER_USERNAME_LENGTH)
  .regex(MASTER_NAME_PATTERN, 'Start with a letter; use letters, numbers and underscores');

const masterDatabaseNameSchema = z
  .string()
  .min(1)
  .max(MAX_MASTER_DATABASE_NAME_LENGTH)
  .regex(MASTER_NAME_PATTERN, 'Start with a letter; use letters, numbers and underscores');

const catalogIdSchema = z.string().min(1).max(MAX_ID_LENGTH);

/** Fields that only a new database takes; one created from a snapshot inherits them. */
const BLUEPRINT_ONLY_FIELDS = [
  'blueprintId',
  'masterUsername',
  'masterUserPassword',
  'masterDatabaseName',
] as const;
const BLUEPRINT_REQUIRED_FIELDS = [
  'blueprintId',
  'bundleId',
  'masterUsername',
  'masterDatabaseName',
] as const;

type CreateDatabaseRequest =
  | { source: 'blueprint'; input: CreateDatabaseInput }
  | { source: 'snapshot'; input: CreateDatabaseFromSnapshotInput };

/**
 * A new database from a blueprint, or (with snapshotName) a copy of a database snapshot, which
 * keeps the snapshot's engine and credentials. Zones must be in the emulator's one Region: it
 * otherwise places the database in whatever Region the zone names.
 */
function createDatabaseSchema(region: string) {
  return z
    .object({
      name: resourceNameSchema,
      bundleId: catalogIdSchema.optional(),
      availabilityZone: z
        .string()
        .regex(ZONE_PATTERN, 'Not an Availability Zone name')
        .refine((zone) => zone.startsWith(region), { message: `Choose a zone of ${region}` })
        .optional(),
      publiclyAccessible: z.boolean().optional(),
      tags: tagsInputSchema.default([]),
      snapshotName: resourceNameSchema.optional(),
      blueprintId: catalogIdSchema.optional(),
      masterUsername: masterUsernameSchema.optional(),
      masterUserPassword: masterPasswordSchema.optional(),
      masterDatabaseName: masterDatabaseNameSchema.optional(),
    })
    .transform((body, context): CreateDatabaseRequest => {
      const shared = {
        name: body.name,
        availabilityZone: body.availabilityZone,
        publiclyAccessible: body.publiclyAccessible,
        tags: body.tags,
      };
      if (body.snapshotName !== undefined) {
        for (const field of BLUEPRINT_ONLY_FIELDS) {
          if (body[field] !== undefined) {
            context.addIssue({
              code: 'custom',
              path: [field],
              message: 'A database created from a snapshot keeps the snapshot value',
            });
          }
        }
        return {
          source: 'snapshot',
          input: { ...shared, snapshotName: body.snapshotName, bundleId: body.bundleId },
        };
      }
      const { blueprintId, bundleId, masterUsername, masterDatabaseName } = body;
      if (!blueprintId || !bundleId || !masterUsername || !masterDatabaseName) {
        for (const field of BLUEPRINT_REQUIRED_FIELDS) {
          if (body[field] === undefined) {
            context.addIssue({ code: 'custom', path: [field], message: 'Required' });
          }
        }
        return z.NEVER;
      }
      return {
        source: 'blueprint',
        input: {
          ...shared,
          blueprintId,
          bundleId,
          masterUsername,
          masterDatabaseName,
          masterUserPassword: body.masterUserPassword,
        },
      };
    });
}

const deleteDatabaseSchema = z
  .object({
    skipFinalSnapshot: z.literal(true).optional(),
    finalSnapshotName: resourceNameSchema.optional(),
  })
  .refine((body) => (body.skipFinalSnapshot === true) !== (body.finalSnapshotName !== undefined), {
    message: 'Either set skipFinalSnapshot or name the final snapshot',
  });

const updateDatabaseSchema = z
  .object({
    publiclyAccessible: z.boolean().optional(),
    backupRetentionEnabled: z.boolean().optional(),
    preferredBackupWindow: z
      .string()
      .regex(BACKUP_WINDOW_PATTERN, 'Use hh24:mi-hh24:mi in UTC, for example 03:00-03:30')
      .optional(),
    preferredMaintenanceWindow: z
      .string()
      .regex(
        MAINTENANCE_WINDOW_PATTERN,
        'Use ddd:hh24:mi-ddd:hh24:mi in UTC, for example Tue:11:30-Tue:12:00',
      )
      .optional(),
    rotateMasterUserPassword: z.literal(true).optional(),
    masterUserPassword: masterPasswordSchema.optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'Name at least one change',
  })
  .refine((body) => !(body.rotateMasterUserPassword && body.masterUserPassword !== undefined), {
    message: 'Either rotate the password or set a new one',
    path: ['masterUserPassword'],
  });

const passwordQuerySchema = z.object({
  version: z.enum(['CURRENT', 'PREVIOUS']).default('CURRENT'),
});

const logEventsQuerySchema = z.object({
  stream: z.string().min(1).max(MAX_LOG_STREAM_NAME_LENGTH),
  token: z.string().min(1).max(MAX_TOKEN_LENGTH).optional(),
});

const createSnapshotSchema = z.object({
  snapshotName: resourceNameSchema,
  tags: tagsInputSchema.default([]),
});

/** Managed databases and their snapshots (the Snapshots area reuses the snapshot routes). */
export function createDatabasesRoutes(context: LightsailContext): Hono {
  const routes = new Hono();

  routes.get('/databases', async (c) => c.json({ databases: await listDatabases(context) }));

  routes.post('/databases', validate('json', createDatabaseSchema(context.region)), async (c) => {
    const request = c.req.valid('json');
    const database =
      request.source === 'snapshot'
        ? await createDatabaseFromSnapshot(context, request.input)
        : await createDatabase(context, request.input);
    return c.json({ database }, 201);
  });

  routes.get('/databases/:name', async (c) =>
    c.json({ database: await getDatabase(context, c.req.param('name')) }),
  );

  routes.patch('/databases/:name', validate('json', updateDatabaseSchema), async (c) => {
    await updateDatabase(context, c.req.param('name'), c.req.valid('json'));
    return c.body(null, 204);
  });

  routes.delete('/databases/:name', validate('json', deleteDatabaseSchema), async (c) => {
    const { finalSnapshotName } = c.req.valid('json');
    await deleteDatabase(context, c.req.param('name'), { finalSnapshotName });
    return c.body(null, 204);
  });

  routes.post('/databases/:name/start', async (c) => {
    await startDatabase(context, c.req.param('name'));
    return c.body(null, 204);
  });

  routes.post('/databases/:name/stop', async (c) => {
    await stopDatabase(context, c.req.param('name'));
    return c.body(null, 204);
  });

  routes.post('/databases/:name/reboot', async (c) => {
    await rebootDatabase(context, c.req.param('name'));
    return c.body(null, 204);
  });

  routes.get('/databases/:name/password', validate('query', passwordQuerySchema), async (c) => {
    const { version } = c.req.valid('query');
    const password = await getMasterPassword(context, c.req.param('name'), version);
    // A password must not stay in a browser or proxy cache
    c.header('Cache-Control', 'no-store');
    return c.json({ password });
  });

  routes.get('/databases/:name/events', async (c) =>
    c.json({ events: await listDatabaseEvents(context, c.req.param('name')) }),
  );

  routes.get('/databases/:name/log-streams', async (c) =>
    c.json({ logStreams: await listLogStreams(context, c.req.param('name')) }),
  );

  routes.get('/databases/:name/log-events', validate('query', logEventsQuerySchema), async (c) => {
    const { stream, token } = c.req.valid('query');
    return c.json(await getLogEvents(context, c.req.param('name'), { streamName: stream, token }));
  });

  routes.post('/databases/:name/snapshots', validate('json', createSnapshotSchema), async (c) => {
    const { snapshotName, tags } = c.req.valid('json');
    const snapshot = await createDatabaseSnapshot(context, {
      databaseName: c.req.param('name'),
      snapshotName,
      tags,
    });
    return c.json({ snapshot }, 201);
  });

  routes.get('/database-snapshots', async (c) =>
    c.json({ snapshots: await listDatabaseSnapshots(context) }),
  );

  routes.get('/database-snapshots/:name', async (c) =>
    c.json({ snapshot: await getDatabaseSnapshot(context, c.req.param('name')) }),
  );

  routes.delete('/database-snapshots/:name', async (c) => {
    await deleteDatabaseSnapshot(context, c.req.param('name'));
    return c.body(null, 204);
  });

  return routes;
}
