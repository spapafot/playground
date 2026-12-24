import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { EventBridgeAreaRoutes } from '../eventbridge-context.js';
import {
  isJsonObject,
  MAX_ARN_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_EVENT_PATTERN_LENGTH,
  MAX_KEY_IDENTIFIER_LENGTH,
  NAME_CHARACTERS,
} from '../schemas.js';
import {
  createArchive,
  deleteArchive,
  getArchive,
  listArchives,
  updateArchive,
} from './archive-service.js';
import { cancelReplay, getReplay, listReplays, startReplay } from './replay-service.js';

const MAX_ARCHIVE_NAME_LENGTH = 48;
const MAX_REPLAY_NAME_LENGTH = 64;

const settingsSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  eventPattern: z
    .string()
    .max(MAX_EVENT_PATTERN_LENGTH)
    .refine(isJsonObject, 'The event pattern must be a JSON object')
    .optional(),
  retentionDays: z.number().int().positive().optional(),
  kmsKeyIdentifier: z.string().min(1).max(MAX_KEY_IDENTIFIER_LENGTH).optional(),
});

const updateArchiveSchema = settingsSchema.extend({
  // Only compared, so a stored value that the form would refuse doesn't block a save
  loaded: z
    .object({
      description: z.string().optional(),
      eventPattern: z.string().optional(),
      retentionDays: z.number().optional(),
      kmsKeyIdentifier: z.string().optional(),
    })
    .optional(),
});

const createArchiveSchema = settingsSchema.extend({
  name: z
    .string()
    .min(1)
    .max(MAX_ARCHIVE_NAME_LENGTH)
    .regex(NAME_CHARACTERS, 'Archive names use letters, numbers, ., - and _'),
  eventBusName: z.string().min(1),
});

const startReplaySchema = z.object({
  name: z
    .string()
    .min(1)
    .max(MAX_REPLAY_NAME_LENGTH)
    .regex(NAME_CHARACTERS, 'Replay names use letters, numbers, ., - and _'),
  archiveName: z.string().min(1),
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  eventsFrom: z.iso.datetime(),
  eventsUntil: z.iso.datetime(),
  ruleArns: z.array(z.string().max(MAX_ARN_LENGTH)).min(1).optional(),
});

export const createArchiveRoutes: EventBridgeAreaRoutes = (eventbridge) =>
  new Hono()
    .get('/archives', async (context) =>
      context.json({ archives: await listArchives(eventbridge) }),
    )
    .post('/archives', validate('json', createArchiveSchema), async (context) => {
      const arn = await createArchive(eventbridge, context.req.valid('json'));
      return context.json({ arn }, 201);
    })
    .get('/archives/:name', async (context) =>
      context.json({ archive: await getArchive(eventbridge, context.req.param('name')) }),
    )
    .put('/archives/:name', validate('json', updateArchiveSchema), async (context) => {
      const { loaded, ...settings } = context.req.valid('json');
      const arn = await updateArchive(eventbridge, context.req.param('name'), settings, loaded);
      return context.json({ arn });
    })
    .delete('/archives/:name', async (context) => {
      await deleteArchive(eventbridge, context.req.param('name'));
      return context.body(null, 204);
    })
    .get('/replays', async (context) => context.json({ replays: await listReplays(eventbridge) }))
    .post('/replays', validate('json', startReplaySchema), async (context) => {
      const arn = await startReplay(eventbridge, context.req.valid('json'));
      return context.json({ arn }, 201);
    })
    .get('/replays/:name', async (context) =>
      context.json({ replay: await getReplay(eventbridge, context.req.param('name')) }),
    )
    .post('/replays/:name/cancel', async (context) => {
      await cancelReplay(eventbridge, context.req.param('name'));
      return context.body(null, 204);
    });
