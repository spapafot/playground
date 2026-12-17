import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { tagsSchema } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { getBucketProperties, setBucketTags, setVersioning } from './properties-service.js';

const versioningSchema = z.object({ enabled: z.boolean() });
const bucketTagsSchema = z.object({ tags: tagsSchema });

/** The bucket page's Properties tab (/buckets/:bucket/properties and one route per setting). */
export function createPropertiesRoutes(context: S3Context): Hono {
  const routes = new Hono();

  routes.get('/buckets/:bucket/properties', async (c) =>
    c.json(await getBucketProperties(context, c.req.param('bucket'))),
  );

  routes.put('/buckets/:bucket/versioning', validate('json', versioningSchema), async (c) => {
    await setVersioning(context, c.req.param('bucket'), c.req.valid('json').enabled);
    return c.body(null, 204);
  });

  routes.put('/buckets/:bucket/tags', validate('json', bucketTagsSchema), async (c) => {
    await setBucketTags(context, c.req.param('bucket'), c.req.valid('json').tags);
    return c.body(null, 204);
  });

  return routes;
}
