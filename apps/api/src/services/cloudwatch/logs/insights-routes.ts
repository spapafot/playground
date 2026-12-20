import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { InsightsService } from './insights-service.js';
import { createLookupTableRoutes } from './lookup-tables-routes.js';
import { logGroupName } from './routes.js';

/** StartQuery's limits: queries up to 10,000 characters over at most 50 log groups. */
const MAX_QUERY_LENGTH = 10_000;
const MAX_QUERY_LOG_GROUPS = 50;
const MAX_QUERY_LIMIT = 10_000;

const startQuerySchema = z
  .object({
    queryString: z.string().trim().min(1, 'Enter a query').max(MAX_QUERY_LENGTH),
    logGroupNames: z.array(logGroupName).max(MAX_QUERY_LOG_GROUPS).default([]),
    startTime: z.number().int().min(0),
    endTime: z.number().int().min(0),
    limit: z.number().int().min(1).max(MAX_QUERY_LIMIT).optional(),
  })
  .refine((input) => input.startTime < input.endTime, {
    path: ['endTime'],
    message: 'The end time must be after the start time',
  });

/**
 * Logs Insights queries, mounted under /logs: start one, poll its results, stop it, list recent
 * ones.
 */
export function createInsightsRoutes(service: InsightsService) {
  return new Hono()
    .get('/queries', async (context) => context.json({ queries: await service.listQueries() }))
    .post('/queries', validate('json', startQuerySchema), async (context) => {
      const queryId = await service.startQuery(context.req.valid('json'));
      return context.json({ queryId }, 201);
    })
    .get('/queries/:id', async (context) =>
      context.json({ query: await service.getQueryResults(context.req.param('id')) }),
    )
    .post('/queries/:id/stop', async (context) => {
      await service.stopQuery(context.req.param('id'));
      return context.body(null, 204);
    })
    .route('/', createLookupTableRoutes(service.lookupTables));
}
