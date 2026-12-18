import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../../shared/metrics-query.js';
import type { LambdaContext } from '../lambda-context.js';
import { getAccountMetrics, getAccountSummary } from './dashboard-service.js';

/** The side navigation's Dashboard: account settings and account-level metrics. */
export function createDashboardRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/dashboard/account', async (c) =>
    c.json({ account: await getAccountSummary(context) }),
  );

  routes.get('/dashboard/metrics', validate('query', metricsQuerySchema), async (c) =>
    c.json({
      metrics: await getAccountMetrics(context.cloudWatch(), toMetricWindow(c.req.valid('query'))),
    }),
  );

  return routes;
}
