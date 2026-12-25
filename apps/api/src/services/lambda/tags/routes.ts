import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { arnSchema, tagsSchema } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  listFunctionTags,
  listResourceTags,
  setFunctionTags,
  setResourceTags,
} from './tags-service.js';

const setTagsSchema = z.object({
  tags: tagsSchema,
  /** The tags that the page was opened with. */
  loaded: z.record(z.string(), z.string()).optional(),
});
const resourceParamSchema = z.object({ arn: arnSchema });

/**
 * Tags of a function (/functions/:name/tags) and, by ARN, of Lambda's other resources; PUT takes
 * the full set and saves what differs from `loaded`.
 */
export function createTagsRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions/:name/tags', async (c) =>
    c.json({ tags: await listFunctionTags(context, c.req.param('name')) }),
  );

  routes.put('/functions/:name/tags', validate('json', setTagsSchema), async (c) => {
    const { tags, loaded } = c.req.valid('json');
    await setFunctionTags(context, c.req.param('name'), tags, loaded);
    return c.body(null, 204);
  });

  routes.get('/resource-tags/:arn', validate('param', resourceParamSchema), async (c) =>
    c.json({ tags: await listResourceTags(context, c.req.valid('param').arn) }),
  );

  routes.put(
    '/resource-tags/:arn',
    validate('param', resourceParamSchema),
    validate('json', setTagsSchema),
    async (c) => {
      const { tags, loaded } = c.req.valid('json');
      await setResourceTags(context, c.req.valid('param').arn, tags, loaded);
      return c.body(null, 204);
    },
  );

  return routes;
}
