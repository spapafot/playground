import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { EcsContext } from '../ecs-context.js';
import { listClusterEvents } from './cluster-events-service.js';
import {
  getEventCapture,
  turnOffEventCapture,
  turnOnEventCapture,
} from './event-capture-service.js';

const eventsQuerySchema = z.object({
  /** In milliseconds since 1970. */
  startTime: z.string().regex(/^\d+$/, 'Expected a whole number').transform(Number).optional(),
});

const EVENT_CAPTURE_PATH = '/clusters/:cluster/event-capture';

/** The cluster's event history: the ECS events that an EventBridge rule saves in a log group. */
export function createEventHistoryRoutes(context: EcsContext): Hono {
  const routes = new Hono();

  routes.get(EVENT_CAPTURE_PATH, async (c) =>
    c.json({ eventCapture: await getEventCapture(context, c.req.param('cluster')) }),
  );

  routes.put(EVENT_CAPTURE_PATH, async (c) => {
    await turnOnEventCapture(context, c.req.param('cluster'));
    return c.body(null, 204);
  });

  routes.delete(EVENT_CAPTURE_PATH, async (c) => {
    await turnOffEventCapture(context, c.req.param('cluster'));
    return c.body(null, 204);
  });

  routes.get('/clusters/:cluster/events', validate('query', eventsQuerySchema), async (c) =>
    c.json(
      await listClusterEvents(context, c.req.param('cluster'), c.req.valid('query').startTime),
    ),
  );

  return routes;
}
