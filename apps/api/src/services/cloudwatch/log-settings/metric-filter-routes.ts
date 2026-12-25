import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import {
  createMetricFilterSchema,
  testMetricFilterSchema,
  updateMetricFilterSchema,
} from './log-settings-schemas.js';
import type { MetricFiltersService } from './metric-filters-service.js';

export function createMetricFilterRoutes(service: MetricFiltersService) {
  return new Hono()
    .get('/log-groups/:name/metric-filters', async (context) =>
      context.json({ metricFilters: await service.listMetricFilters(context.req.param('name')) }),
    )
    .post(
      '/log-groups/:name/metric-filters',
      validate('json', createMetricFilterSchema),
      async (context) => {
        const metricFilter = await service.createMetricFilter(
          context.req.param('name'),
          context.req.valid('json'),
        );
        return context.json({ metricFilter }, 201);
      },
    )
    .get('/log-groups/:name/metric-filters/:filter', async (context) =>
      context.json({
        metricFilter: await service.getMetricFilter(
          context.req.param('name'),
          context.req.param('filter'),
        ),
      }),
    )
    .put(
      '/log-groups/:name/metric-filters/:filter',
      validate('json', updateMetricFilterSchema),
      async (context) => {
        const { loaded, ...edited } = context.req.valid('json');
        const metricFilter = await service.updateMetricFilter(
          context.req.param('name'),
          context.req.param('filter'),
          edited,
          loaded,
        );
        return context.json({ metricFilter });
      },
    )
    .delete('/log-groups/:name/metric-filters/:filter', async (context) => {
      await service.deleteMetricFilter(context.req.param('name'), context.req.param('filter'));
      return context.body(null, 204);
    })
    .post('/metric-filters/test', validate('json', testMetricFilterSchema), async (context) => {
      const { filterPattern, logEventMessages } = context.req.valid('json');
      return context.json({
        matches: await service.testMetricFilter(filterPattern, logEventMessages),
      });
    });
}
