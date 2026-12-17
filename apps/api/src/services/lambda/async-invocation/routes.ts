import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { arnSchema } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { getAsyncInvocation, updateAsyncInvocation } from './async-invocation-service.js';
import { deleteDestination, listDestinations, putDestination } from './destinations-service.js';

const MAX_RETRY_ATTEMPTS = 2;
const MIN_EVENT_AGE_SECONDS = 60;
const MAX_EVENT_AGE_SECONDS = 21_600;

const asyncInvocationSchema = z.object({
  maximumRetryAttempts: z.number().int().min(0).max(MAX_RETRY_ATTEMPTS),
  maximumEventAgeInSeconds: z.number().int().min(MIN_EVENT_AGE_SECONDS).max(MAX_EVENT_AGE_SECONDS),
  deadLetterArn: arnSchema.nullable(),
});

const destinationKeySchema = z
  .object({
    condition: z.enum(['OnSuccess', 'OnFailure']),
    eventSourceMappingUuid: z.uuid().nullable().default(null),
  })
  .refine(
    ({ condition, eventSourceMappingUuid }) =>
      eventSourceMappingUuid === null || condition === 'OnFailure',
    { message: 'An event source mapping only has an on-failure destination' },
  );

const destinationSchema = destinationKeySchema.and(
  z.object({ destinationArn: arnSchema, addRequiredPermissions: z.boolean().default(false) }),
);

/** Asynchronous invocation settings and destinations of a function. */
export function createAsyncInvocationRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions/:name/async-invocation', async (c) =>
    c.json({ asyncInvocation: await getAsyncInvocation(context, c.req.param('name')) }),
  );

  routes.put(
    '/functions/:name/async-invocation',
    validate('json', asyncInvocationSchema),
    async (c) =>
      c.json({
        asyncInvocation: await updateAsyncInvocation(
          context,
          c.req.param('name'),
          c.req.valid('json'),
        ),
      }),
  );

  routes.get('/functions/:name/destinations', async (c) =>
    c.json({ destinations: await listDestinations(context, c.req.param('name')) }),
  );

  routes.put('/functions/:name/destinations', validate('json', destinationSchema), async (c) => {
    await putDestination(context, c.req.param('name'), c.req.valid('json'));
    return c.body(null, 204);
  });

  // The key of a destination holds a UUID or nothing, so it travels in the body
  routes.delete(
    '/functions/:name/destinations',
    validate('json', destinationKeySchema),
    async (c) => {
      await deleteDestination(context, c.req.param('name'), c.req.valid('json'));
      return c.body(null, 204);
    },
  );

  return routes;
}
