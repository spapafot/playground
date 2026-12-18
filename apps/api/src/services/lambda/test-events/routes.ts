import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { isJson } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  deleteShareableTestEvent,
  listShareableTestEvents,
  saveShareableTestEvent,
} from './shareable-test-events-service.js';

/** The console's rules for test event names. */
const EVENT_NAME_PATTERN = /^[A-Za-z0-9._-]{1,25}$/;
/** EventBridge Schemas takes schema content up to 100 KB. */
const MAX_EVENT_LENGTH = 100_000;

const eventParamSchema = z.object({
  name: z.string().min(1),
  eventName: z.string().regex(EVENT_NAME_PATTERN, 'Use up to 25 letters, digits, ".", "-" and "_"'),
});

const eventBodySchema = z.object({
  event: z.string().max(MAX_EVENT_LENGTH).refine(isJson, 'The event must be valid JSON'),
});

/** Shareable test events, kept in EventBridge Schemas as the console keeps them. */
export function createTestEventsRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions/:name/shareable-test-events', async (c) =>
    c.json({ events: await listShareableTestEvents(context, c.req.param('name')) }),
  );

  routes.put(
    '/functions/:name/shareable-test-events/:eventName',
    validate('param', eventParamSchema),
    validate('json', eventBodySchema),
    async (c) => {
      const { name, eventName } = c.req.valid('param');
      await saveShareableTestEvent(context, name, eventName, c.req.valid('json').event);
      return c.body(null, 204);
    },
  );

  routes.delete(
    '/functions/:name/shareable-test-events/:eventName',
    validate('param', eventParamSchema),
    async (c) => {
      const { name, eventName } = c.req.valid('param');
      await deleteShareableTestEvent(context, name, eventName);
      return c.body(null, 204);
    },
  );

  return routes;
}
