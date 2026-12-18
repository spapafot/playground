import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../../shared/metrics-query.js';
import type { LambdaContext } from '../lambda-context.js';
import { getFunctionMetrics } from './function-metrics.js';
import { listLogEventsSince } from './live-tail.js';
import { listFailedInvocations, listMostExpensiveInvocations } from './log-insights.js';
import { listRecentInvocations } from './recent-invocations.js';

const MAX_FILTER_PATTERN_LENGTH = 1024;

/** "<name>", "<name>:<version>" or "<name>:<alias>", the Resource dimension of the metrics. */
const RESOURCE_PATTERN = /^[\w-]{1,140}(:[\w$-]{1,128})?$/;

const functionMetricsQuerySchema = metricsQuerySchema.extend({
  resource: z.string().regex(RESOURCE_PATTERN).optional(),
});

/** Published versions are numbered; the version page narrows the logs to one of them. */
const versionSchema = z
  .string()
  .regex(/^\d{1,10}$/)
  .optional();

const insightsWindowSchema = z
  .object({
    startTime: z.coerce.number().int().min(0),
    endTime: z.coerce.number().int().min(0),
    version: versionSchema,
  })
  .refine((query) => query.endTime > query.startTime, {
    message: 'endTime must be after startTime',
    path: ['endTime'],
  });

const logEventsQuerySchema = z.object({
  startTime: z.coerce.number().int().min(0),
  filterPattern: z.string().max(MAX_FILTER_PATTERN_LENGTH).optional(),
});

/** What the Monitor tab shows: recent invocations and CloudWatch metrics; and Live Tail. */
export function createMonitoringRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get(
    '/functions/:name/invocations',
    validate('query', z.object({ version: versionSchema })),
    async (c) =>
      c.json({
        invocations: await listRecentInvocations(
          context,
          c.req.param('name'),
          c.req.valid('query').version,
        ),
      }),
  );

  routes.get('/functions/:name/metrics', validate('query', functionMetricsQuerySchema), async (c) =>
    c.json({
      metrics: await getFunctionMetrics(
        context.cloudWatch(),
        c.req.param('name'),
        toMetricWindow(c.req.valid('query')),
        c.req.valid('query').resource,
      ),
    }),
  );

  routes.get('/functions/:name/log-events', validate('query', logEventsQuerySchema), async (c) =>
    c.json(await listLogEventsSince(context, c.req.param('name'), c.req.valid('query'))),
  );

  /** The two Logs Insights tables of the console's Monitor tab, for the dashboard's window. */
  routes.get(
    '/functions/:name/expensive-invocations',
    validate('query', insightsWindowSchema),
    async (c) =>
      c.json({
        invocations: await listMostExpensiveInvocations(
          context,
          c.req.param('name'),
          c.req.valid('query'),
        ),
      }),
  );

  routes.get(
    '/functions/:name/failed-invocations',
    validate('query', insightsWindowSchema),
    async (c) =>
      c.json({
        invocations: await listFailedInvocations(
          context,
          c.req.param('name'),
          c.req.valid('query'),
        ),
      }),
  );

  return routes;
}
