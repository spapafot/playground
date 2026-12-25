import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { METRIC_QUERY_TYPES, type MetricQueriesService } from './metric-queries-service.js';

/** CloudWatch's limit on a definition path, in UTF-8 bytes. */
export const MAX_QUERY_PATH_BYTES = 1015;
/** Expressions are not run when saved; this keeps one definition a reasonable size. */
export const MAX_QUERY_EXPRESSION_LENGTH = 10_000;

function utf8Length(text: string): number {
  return new TextEncoder().encode(text).length;
}

export const metricQueryPath = z
  .string()
  .trim()
  .min(1, 'Enter a name.')
  .refine((path) => utf8Length(path) <= MAX_QUERY_PATH_BYTES, {
    message: `The name can be at most ${MAX_QUERY_PATH_BYTES} bytes.`,
  })
  .refine((path) => !path.startsWith('/') && !path.endsWith('/'), {
    message: "The name can't start or end with a slash.",
  })
  .refine((path) => !path.includes('//'), {
    message: "The name can't contain an empty folder name (//).",
  });

const metricQuerySchema = z.object({
  path: metricQueryPath,
  expression: z.string().trim().min(1, 'Enter a query.').max(MAX_QUERY_EXPRESSION_LENGTH),
  type: z.enum(METRIC_QUERY_TYPES),
});
const updateMetricQuerySchema = metricQuerySchema.extend({
  loaded: z.object({ path: z.string(), expression: z.string(), type: z.string() }).optional(),
});

export function createMetricQueriesRoutes(service: MetricQueriesService) {
  return new Hono()
    .get('/metric-queries', async (context) =>
      context.json({ queries: await service.listQueries() }),
    )
    .post('/metric-queries', validate('json', metricQuerySchema), async (context) =>
      context.json({ query: await service.createQuery(context.req.valid('json')) }, 201),
    )
    .get('/metric-queries/:id', async (context) =>
      context.json({ query: await service.getQuery(context.req.param('id')) }),
    )
    .put('/metric-queries/:id', validate('json', updateMetricQuerySchema), async (context) => {
      const { loaded, ...edited } = context.req.valid('json');
      const query = await service.updateQuery(context.req.param('id'), edited, loaded);
      return context.json({ query });
    })
    .delete('/metric-queries/:id', async (context) => {
      await service.deleteQuery(context.req.param('id'));
      return context.body(null, 204);
    });
}
