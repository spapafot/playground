import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { LogsService } from './logs-service.js';

const MAX_NAME_LENGTH = 512;
const MAX_EVENTS_LIMIT = 10_000;
const LOG_GROUP_NAME_PATTERN = /^[.\-_/#A-Za-z0-9]+$/;
/** Stream names may hold anything but ":" and "*". */
const LOG_STREAM_NAME_PATTERN = /^[^:*]+$/;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

/** The only retention periods PutRetentionPolicy accepts. */
export const RETENTION_DAYS = [
  1, 3, 5, 7, 14, 30, 60, 90, 120, 150, 180, 365, 400, 545, 731, 1096, 1827, 2192, 2557, 2922, 3288,
  3653,
] as const;

const retentionInDays = z
  .number()
  .int()
  .refine((days) => (RETENTION_DAYS as readonly number[]).includes(days), {
    message: `Retention must be one of ${RETENTION_DAYS.join(', ')} days`,
  });

export const logGroupName = z
  .string()
  .min(1)
  .max(MAX_NAME_LENGTH)
  .regex(LOG_GROUP_NAME_PATTERN, 'Log group names use letters, numbers, ., -, _, / and #');

const logStreamName = z
  .string()
  .min(1)
  .max(MAX_NAME_LENGTH)
  .regex(LOG_STREAM_NAME_PATTERN, 'Log stream names cannot contain ":" or "*"');

const createLogGroupSchema = z.object({
  name: logGroupName,
  retentionInDays: retentionInDays.nullable().optional(),
  logGroupClass: z.enum(['STANDARD', 'INFREQUENT_ACCESS', 'DELIVERY']).optional(),
  kmsKeyId: z.string().optional(),
  deletionProtection: z.boolean().optional(),
  tags: z.record(z.string().min(1), z.string()).optional(),
});

const retentionSchema = z.object({ retentionInDays: retentionInDays.nullable() });
const deletionProtectionSchema = z.object({ enabled: z.boolean() });
const tagMap = z.record(z.string().min(1), z.string());
const tagsSchema = z.object({ tags: tagMap, loaded: tagMap.optional() });
const createLogStreamSchema = z.object({ name: logStreamName });

/** Query values arrive as text; times are epoch milliseconds. */
const wholeNumberText = z
  .string()
  .regex(WHOLE_NUMBER_PATTERN, 'Expected a whole number')
  .transform(Number);
const eventsLimitText = wholeNumberText.pipe(z.number().min(1).max(MAX_EVENTS_LIMIT));

const listLogStreamsQuery = z.object({
  nextToken: z.string().min(1).optional(),
  prefix: z.string().min(1).optional(),
});

const getLogEventsQuery = z.object({
  startFromHead: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  nextToken: z.string().min(1).optional(),
  startTime: wholeNumberText.optional(),
  endTime: wholeNumberText.optional(),
  limit: eventsLimitText.optional(),
});

const filterLogEventsQuery = z.object({
  filterPattern: z.string().optional(),
  // Hono passes a repeated query parameter as an array and a single one as a string
  logStreamName: z
    .union([z.string().min(1), z.array(z.string().min(1))])
    .transform((names) => (Array.isArray(names) ? names : [names]))
    .optional(),
  startTime: wholeNumberText.optional(),
  endTime: wholeNumberText.optional(),
  nextToken: z.string().min(1).optional(),
  limit: eventsLimitText.optional(),
});

export function createLogsRoutes(service: LogsService) {
  return new Hono()
    .get('/log-groups', async (context) =>
      context.json({ logGroups: await service.listLogGroups() }),
    )
    .post('/log-groups', validate('json', createLogGroupSchema), async (context) => {
      const input = context.req.valid('json');
      await service.createLogGroup(input);
      return context.json({ name: input.name }, 201);
    })
    .get('/log-groups/:name', async (context) =>
      context.json({ logGroup: await service.getLogGroup(context.req.param('name')) }),
    )
    .delete('/log-groups/:name', async (context) => {
      await service.deleteLogGroup(context.req.param('name'));
      return context.body(null, 204);
    })
    .put('/log-groups/:name/retention', validate('json', retentionSchema), async (context) => {
      const { retentionInDays: days } = context.req.valid('json');
      await service.setRetention(context.req.param('name'), days);
      return context.body(null, 204);
    })
    .put(
      '/log-groups/:name/deletion-protection',
      validate('json', deletionProtectionSchema),
      async (context) => {
        const { enabled } = context.req.valid('json');
        await service.setDeletionProtection(context.req.param('name'), enabled);
        return context.body(null, 204);
      },
    )
    .put('/log-groups/:name/tags', validate('json', tagsSchema), async (context) => {
      await service.setTags(context.req.param('name'), context.req.valid('json'));
      return context.body(null, 204);
    })
    .get('/log-groups/:name/streams', validate('query', listLogStreamsQuery), async (context) =>
      context.json(
        await service.listLogStreams(context.req.param('name'), context.req.valid('query')),
      ),
    )
    .post('/log-groups/:name/streams', validate('json', createLogStreamSchema), async (context) => {
      const { name } = context.req.valid('json');
      await service.createLogStream(context.req.param('name'), name);
      return context.json({ name }, 201);
    })
    .delete('/log-groups/:name/streams/:stream', async (context) => {
      await service.deleteLogStream(context.req.param('name'), context.req.param('stream'));
      return context.body(null, 204);
    })
    .get(
      '/log-groups/:name/streams/:stream/events',
      validate('query', getLogEventsQuery),
      async (context) =>
        context.json(
          await service.getLogEvents(
            context.req.param('name'),
            context.req.param('stream'),
            context.req.valid('query'),
          ),
        ),
    )
    .get('/log-groups/:name/events', validate('query', filterLogEventsQuery), async (context) => {
      const { logStreamName: logStreamNames, ...options } = context.req.valid('query');
      return context.json(
        await service.filterLogEvents(context.req.param('name'), { ...options, logStreamNames }),
      );
    });
}
