import { BucketNamespace } from '@aws-sdk/client-s3';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import {
  objectOwnershipSchema,
  publicAccessBlockSchema,
} from '../permissions/permissions-schemas.js';
import { tagsSchema } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { encryptionSchema } from '../s3-object-settings.js';
import {
  createBucket,
  deleteBucket,
  emptyBucket,
  getBucket,
  listBuckets,
} from './buckets-service.js';

const bucketNameSchema = z
  .string()
  .min(3)
  .max(63)
  .regex(/^[a-z0-9][a-z0-9.-]*[a-z0-9]$/, 'Bucket names use lowercase letters, numbers, . and -');

const createBucketSchema = z.object({
  name: bucketNameSchema,
  namespace: z.enum(BucketNamespace).optional(),
  ownership: objectOwnershipSchema.optional(),
  publicAccessBlock: publicAccessBlockSchema.optional(),
  versioning: z.boolean().optional(),
  objectLock: z.boolean().optional(),
  encryption: encryptionSchema.optional(),
  tags: tagsSchema.optional(),
});

/** Buckets: list, create, delete and empty (/buckets). */
export function createBucketsRoutes(context: S3Context): Hono {
  const routes = new Hono();

  routes.get('/buckets', async (c) => c.json({ buckets: await listBuckets(context) }));

  // The "Browse S3" dialog of the web app's S3 location field asks every service this way
  routes.get('/s3-buckets', async (c) => {
    const buckets = await listBuckets(context);
    return c.json({
      buckets: buckets.map(({ name, creationDate }) => ({ name, createdAt: creationDate })),
    });
  });

  routes.post('/buckets', validate('json', createBucketSchema), async (c) => {
    const input = c.req.valid('json');
    await createBucket(context, input);
    return c.json({ name: input.name }, 201);
  });

  routes.get('/buckets/:bucket', async (c) =>
    c.json({ bucket: await getBucket(context, c.req.param('bucket')) }),
  );

  routes.delete('/buckets/:bucket', async (c) => {
    await deleteBucket(context, c.req.param('bucket'));
    return c.body(null, 204);
  });

  routes.post('/buckets/:bucket/empty', async (c) =>
    c.json(await emptyBucket(context, c.req.param('bucket'))),
  );

  return routes;
}
