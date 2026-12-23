import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../../shared/metrics-query.js';
import type { EcsContext } from '../ecs-context.js';
import { getClusterMetrics, getServiceMetrics } from './ecs-metrics-service.js';

/** The CloudWatch metrics of a cluster and of a service. */
export function createEcsMetricsRoutes(context: EcsContext): Hono {
  const routes = new Hono();

  routes.get('/clusters/:cluster/metrics', validate('query', metricsQuerySchema), async (c) =>
    c.json({
      metrics: await getClusterMetrics(
        context,
        c.req.param('cluster'),
        toMetricWindow(c.req.valid('query')),
      ),
    }),
  );

  routes.get(
    '/clusters/:cluster/services/:service/metrics',
    validate('query', metricsQuerySchema),
    async (c) =>
      c.json({
        metrics: await getServiceMetrics(
          context,
          c.req.param('cluster'),
          c.req.param('service'),
          toMetricWindow(c.req.valid('query')),
        ),
      }),
  );

  return routes;
}
