import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import {
  arnSchema,
  isJson,
  qualifiedFunctionName,
  qualifierQuerySchema,
  tagsSchema,
} from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  createEventSourceMapping,
  deleteEventSourceMapping,
  getEventSourceMapping,
  listAllEventSourceMappings,
  listEventSourceMappings,
  listEventSourceMappingsForSource,
  updateEventSourceMapping,
} from './event-source-mappings-service.js';

const MAX_BATCH_SIZE = 10_000;
const MAX_BATCHING_WINDOW_SECONDS = 300;
const MIN_MAXIMUM_CONCURRENCY = 2;
const MAX_MAXIMUM_CONCURRENCY = 1000;
const MAX_FILTERS = 5;
const MAX_POLLERS = 2000;
const UNLIMITED = -1;
const MAX_RETRY_ATTEMPTS = 10_000;
const MIN_RECORD_AGE_SECONDS = 60;
const MAX_RECORD_AGE_SECONDS = 604_800;
const MAX_PARALLELIZATION_FACTOR = 10;
const MAX_TUMBLING_WINDOW_SECONDS = 900;
const MAX_NAME_LENGTH = 1000;

const listQuerySchema = z.object({ eventSourceArn: arnSchema.optional() });

const settingsSchema = z.object({
  enabled: z.boolean(),
  batchSize: z.number().int().min(1).max(MAX_BATCH_SIZE).optional(),
  maximumBatchingWindowInSeconds: z
    .number()
    .int()
    .min(0)
    .max(MAX_BATCHING_WINDOW_SECONDS)
    .optional(),
  maximumConcurrency: z
    .number()
    .int()
    .min(MIN_MAXIMUM_CONCURRENCY)
    .max(MAX_MAXIMUM_CONCURRENCY)
    .nullable()
    .optional(),
  reportBatchItemFailures: z.boolean().optional(),
  filterPatterns: z
    .array(z.string().refine(isJson, 'Each filter must be valid JSON'))
    .max(MAX_FILTERS)
    .optional(),
  kmsKeyArn: arnSchema.nullable().optional(),
  metricsEnabled: z.boolean().optional(),
  provisionedPollers: z
    .object({
      minimum: z.number().int().min(1).max(MAX_POLLERS),
      maximum: z.number().int().min(1).max(MAX_POLLERS),
    })
    .nullable()
    .optional(),
  maximumRetryAttempts: z.number().int().min(UNLIMITED).max(MAX_RETRY_ATTEMPTS).optional(),
  maximumRecordAgeInSeconds: z
    .union([
      z.literal(UNLIMITED),
      z.number().int().min(MIN_RECORD_AGE_SECONDS).max(MAX_RECORD_AGE_SECONDS),
    ])
    .optional(),
  bisectBatchOnFunctionError: z.boolean().optional(),
  parallelizationFactor: z.number().int().min(1).max(MAX_PARALLELIZATION_FACTOR).optional(),
  tumblingWindowInSeconds: z.number().int().min(0).max(MAX_TUMBLING_WINDOW_SECONDS).optional(),
  onFailureDestinationArn: arnSchema.nullable().optional(),
});

const sourceNameSchema = z.string().min(1).max(MAX_NAME_LENGTH);

const createEventSourceMappingSchema = settingsSchema.extend({
  eventSourceArn: arnSchema,
  startingPosition: z.enum(['TRIM_HORIZON', 'LATEST', 'AT_TIMESTAMP']).optional(),
  startingPositionTimestamp: z.iso.datetime().optional(),
  topic: sourceNameSchema.optional(),
  consumerGroupId: sourceNameSchema.optional(),
  queue: sourceNameSchema.optional(),
  virtualHost: sourceNameSchema.optional(),
  credentialsSecretArn: arnSchema.optional(),
  tags: tagsSchema.optional(),
});

const updateEventSourceMappingSchema = settingsSchema.partial().extend({
  /** The filters and the provisioned mode as the form showed them. */
  loaded: z
    .object({
      filterPatterns: z.array(z.string()),
      provisionedPollers: z.object({ minimum: z.number(), maximum: z.number() }).nullable(),
    })
    .partial()
    .optional(),
});

/** Event source mappings: of one function, of one event source, or all of them. */
export function createTriggersRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get(
    '/functions/:name/event-source-mappings',
    validate('query', qualifierQuerySchema),
    async (c) => {
      const functionName = qualifiedFunctionName(
        c.req.param('name'),
        c.req.valid('query').qualifier,
      );
      return c.json({ eventSourceMappings: await listEventSourceMappings(context, functionName) });
    },
  );

  routes.post(
    '/functions/:name/event-source-mappings',
    validate('query', qualifierQuerySchema),
    validate('json', createEventSourceMappingSchema),
    async (c) => {
      const eventSourceMapping = await createEventSourceMapping(
        context,
        qualifiedFunctionName(c.req.param('name'), c.req.valid('query').qualifier),
        c.req.valid('json'),
      );
      return c.json({ eventSourceMapping }, 201);
    },
  );

  routes.get('/event-source-mappings', validate('query', listQuerySchema), async (c) => {
    const { eventSourceArn } = c.req.valid('query');
    return c.json({
      eventSourceMappings: eventSourceArn
        ? await listEventSourceMappingsForSource(context, eventSourceArn)
        : await listAllEventSourceMappings(context),
    });
  });

  routes.get('/event-source-mappings/:uuid', async (c) =>
    c.json({ eventSourceMapping: await getEventSourceMapping(context, c.req.param('uuid')) }),
  );

  routes.patch(
    '/event-source-mappings/:uuid',
    validate('json', updateEventSourceMappingSchema),
    async (c) =>
      c.json({
        eventSourceMapping: await updateEventSourceMapping(
          context,
          c.req.param('uuid'),
          c.req.valid('json'),
        ),
      }),
  );

  routes.delete('/event-source-mappings/:uuid', async (c) => {
    await deleteEventSourceMapping(context, c.req.param('uuid'));
    return c.body(null, 204);
  });

  return routes;
}
