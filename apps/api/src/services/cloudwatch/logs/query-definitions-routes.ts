import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { QueryDefinitionsService } from './query-definitions-service.js';
import { logGroupName } from './routes.js';

/** PutQueryDefinition's limits: names up to 255 characters, queries up to 10,000. */
const MAX_NAME_LENGTH = 255;
const MAX_QUERY_LENGTH = 10_000;
const MAX_QUERY_LOG_GROUPS = 50;
const NAME_PATTERN = /^[^\p{Cc}]+$/u;

const saveQuerySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a query name')
    .max(MAX_NAME_LENGTH)
    .regex(NAME_PATTERN, 'Query names cannot contain control characters'),
  queryString: z.string().trim().min(1, 'Enter a query').max(MAX_QUERY_LENGTH),
  logGroupNames: z.array(logGroupName).max(MAX_QUERY_LOG_GROUPS).default([]),
});
const updateQuerySchema = saveQuerySchema.extend({
  loaded: z
    .object({
      name: z.string(),
      queryString: z.string(),
      logGroupNames: z.array(z.string()),
    })
    .optional(),
});

/** Saved queries (query definitions), mounted under /logs. */
export function createQueryDefinitionsRoutes(service: QueryDefinitionsService) {
  return new Hono()
    .get('/query-definitions', async (context) =>
      context.json({ queryDefinitions: await service.listSavedQueries() }),
    )
    .post('/query-definitions', validate('json', saveQuerySchema), async (context) =>
      context.json(
        { queryDefinition: await service.createSavedQuery(context.req.valid('json')) },
        201,
      ),
    )
    .put('/query-definitions/:id', validate('json', updateQuerySchema), async (context) => {
      const { loaded, ...edited } = context.req.valid('json');
      await service.updateSavedQuery(context.req.param('id'), edited, loaded);
      return context.body(null, 204);
    })
    .delete('/query-definitions/:id', async (context) => {
      await service.deleteSavedQuery(context.req.param('id'));
      return context.body(null, 204);
    });
}
