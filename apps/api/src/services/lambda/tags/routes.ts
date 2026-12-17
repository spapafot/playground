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

const setTagsSchema = z.object({ tags: tagsSchema });
const resourceParamSchema = z.object({ arn: arnSchema });

/**
 * Tags of a function (/functions/:name/tags) and, by ARN, of Lambda's other resources; PUT takes
 * the full set.
 */
export function createTagsRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions/:name/tags', async (c) =>
    c.json({ tags: await listFunctionTags(context, c.req.param('name')) }),
  );

  routes.put('/functions/:name/tags', validate('json', setTagsSchema), async (c) => {
    await setFunctionTags(context, c.req.param('name'), c.req.valid('json').tags);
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
      await setResourceTags(context, c.req.valid('param').arn, c.req.valid('json').tags);
      return c.body(null, 204);
    },
  );

  return routes;
}
