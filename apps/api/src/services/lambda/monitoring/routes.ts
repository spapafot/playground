import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../../shared/metrics-query.js';
import type { LambdaContext } from '../lambda-context.js';
import { getFunctionMetrics } from './function-metrics.js';
import { listLogEventsSince } from './live-tail.js';
import { listRecentInvocations } from './recent-invocations.js';

const MAX_FILTER_PATTERN_LENGTH = 1024;

const logEventsQuerySchema = z.object({
  startTime: z.coerce.number().int().min(0),
  filterPattern: z.string().max(MAX_FILTER_PATTERN_LENGTH).optional(),
});

/** What the Monitor tab shows: recent invocations and CloudWatch metrics; and Live Tail. */
export function createMonitoringRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions/:name/invocations', async (c) =>
    c.json({ invocations: await listRecentInvocations(context, c.req.param('name')) }),
  );

  routes.get('/functions/:name/metrics', validate('query', metricsQuerySchema), async (c) =>
    c.json({
      metrics: await getFunctionMetrics(
        context.cloudWatch(),
        c.req.param('name'),
        toMetricWindow(c.req.valid('query')),
      ),
    }),
  );

  routes.get('/functions/:name/log-events', validate('query', logEventsQuerySchema), async (c) =>
    c.json(await listLogEventsSince(context, c.req.param('name'), c.req.valid('query'))),
  );

  return routes;
}
