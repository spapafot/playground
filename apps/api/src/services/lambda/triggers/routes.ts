import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { arnSchema, isJson } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  createEventSourceMapping,
  deleteEventSourceMapping,
  listEventSourceMappings,
  listEventSourceMappingsForSource,
  updateEventSourceMapping,
} from './event-source-mappings-service.js';

const MAX_BATCH_SIZE = 10_000;
const MAX_BATCHING_WINDOW_SECONDS = 300;
const MIN_MAXIMUM_CONCURRENCY = 2;
const MAX_MAXIMUM_CONCURRENCY = 1000;
const MAX_FILTERS = 5;

const eventSourceQuerySchema = z.object({ eventSourceArn: arnSchema });

const batchSizeSchema = z.number().int().min(1).max(MAX_BATCH_SIZE);
const batchingWindowSchema = z.number().int().min(0).max(MAX_BATCHING_WINDOW_SECONDS);
const maximumConcurrencySchema = z
  .number()
  .int()
  .min(MIN_MAXIMUM_CONCURRENCY)
  .max(MAX_MAXIMUM_CONCURRENCY);

const createEventSourceMappingSchema = z.object({
  eventSourceArn: arnSchema,
  enabled: z.boolean(),
  batchSize: batchSizeSchema.optional(),
  maximumBatchingWindowInSeconds: batchingWindowSchema.optional(),
  maximumConcurrency: maximumConcurrencySchema.optional(),
  reportBatchItemFailures: z.boolean().optional(),
  filterPatterns: z
    .array(z.string().refine(isJson, 'Each filter must be valid JSON'))
    .max(MAX_FILTERS)
    .optional(),
});

const updateEventSourceMappingSchema = z.object({
  enabled: z.boolean().optional(),
  batchSize: batchSizeSchema.optional(),
  maximumBatchingWindowInSeconds: batchingWindowSchema.optional(),
  maximumConcurrency: maximumConcurrencySchema.nullable().optional(),
});

/** Event source mappings, of one function or of one event source. */
export function createTriggersRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions/:name/event-source-mappings', async (c) =>
    c.json({ eventSourceMappings: await listEventSourceMappings(context, c.req.param('name')) }),
  );

  routes.post(
    '/functions/:name/event-source-mappings',
    validate('json', createEventSourceMappingSchema),
    async (c) => {
      const eventSourceMapping = await createEventSourceMapping(
        context,
        c.req.param('name'),
        c.req.valid('json'),
      );
      return c.json({ eventSourceMapping }, 201);
    },
  );

  routes.get('/event-source-mappings', validate('query', eventSourceQuerySchema), async (c) => {
    const { eventSourceArn } = c.req.valid('query');
    return c.json({
      eventSourceMappings: await listEventSourceMappingsForSource(context, eventSourceArn),
    });
  });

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
