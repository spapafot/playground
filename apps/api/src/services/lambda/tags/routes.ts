import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { tagsSchema } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { listFunctionTags, setFunctionTags } from './tags-service.js';

const setTagsSchema = z.object({ tags: tagsSchema });

/** Tags of a function (/functions/:name/tags); PUT takes the full set. */
export function createTagsRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions/:name/tags', async (c) =>
    c.json({ tags: await listFunctionTags(context, c.req.param('name')) }),
  );

  routes.put('/functions/:name/tags', validate('json', setTagsSchema), async (c) => {
    await setFunctionTags(context, c.req.param('name'), c.req.valid('json').tags);
    return c.body(null, 204);
  });

  return routes;
}
