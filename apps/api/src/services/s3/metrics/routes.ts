import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../../shared/metrics-query.js';
import { loadSection } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import {
  deleteMetricsFilter,
  getRequestMetrics,
  listMetricsFilters,
  putMetricsFilter,
  putMetricsFilterSchema,
} from './request-metrics.js';
import {
  deleteAnalyticsConfiguration,
  listAnalyticsConfigurations,
  putAnalyticsConfiguration,
  putAnalyticsConfigurationSchema,
} from './storage-class-analysis.js';

const FILTERS_PATH = '/buckets/:bucket/metrics-filters';
const ANALYTICS_PATH = '/buckets/:bucket/analytics-configurations';

/** The Metrics tab: request metrics with their filters, and Storage Class Analysis. */
export function createMetricsRoutes(context: S3Context): Hono {
  const routes = new Hono();

  routes.get('/buckets/:bucket/metrics', async (c) => {
    const bucket = c.req.param('bucket');
    const [metricsFilters, analyticsConfigurations] = await Promise.all([
      loadSection(() => listMetricsFilters(context, bucket), []),
      loadSection(() => listAnalyticsConfigurations(context, bucket), []),
    ]);
    return c.json({ metricsFilters, analyticsConfigurations });
  });

  routes.put(FILTERS_PATH, validate('json', putMetricsFilterSchema), async (c) => {
    const { loaded, ...filter } = c.req.valid('json');
    await putMetricsFilter(context, c.req.param('bucket'), filter, loaded);
    return c.body(null, 204);
  });

  routes.delete(`${FILTERS_PATH}/:name`, async (c) => {
    const { bucket, name } = c.req.param();
    await deleteMetricsFilter(context, bucket, name);
    return c.body(null, 204);
  });

  routes.get(
    `${FILTERS_PATH}/:name/request-metrics`,
    validate('query', metricsQuerySchema),
    async (c) => {
      const { bucket, name } = c.req.param();
      const window = toMetricWindow(c.req.valid('query'));
      return c.json({ metrics: await getRequestMetrics(context, bucket, name, window) });
    },
  );

  routes.put(ANALYTICS_PATH, validate('json', putAnalyticsConfigurationSchema), async (c) => {
    const { loaded, ...input } = c.req.valid('json');
    await putAnalyticsConfiguration(context, c.req.param('bucket'), input, loaded);
    return c.body(null, 204);
  });

  routes.delete(`${ANALYTICS_PATH}/:name`, async (c) => {
    const { bucket, name } = c.req.param();
    await deleteAnalyticsConfiguration(context, bucket, name);
    return c.body(null, 204);
  });

  return routes;
}
