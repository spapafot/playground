import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../../shared/metrics-query.js';
import type { LambdaContext } from '../lambda-context.js';
import { getFunctionMetrics } from './function-metrics.js';
import { listRecentInvocations } from './recent-invocations.js';

/** What the Monitor tab shows: recent invocations and CloudWatch metrics. */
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

  return routes;
}
