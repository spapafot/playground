import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { encryptionSchema } from '../shared/encryption.js';
import { policyBodySchema, tagMapSchema, tagsBodySchema } from '../shared/s3-area-common.js';
import type { S3AreaRoutes } from '../shared/s3-area-context.js';
import { listDirectoryBuckets } from './directory-bucket-list.js';
import {
  getDirectoryLifecycleRules,
  lifecycleRulesBodySchema,
  putDirectoryLifecycleRules,
} from './lifecycle-rules.js';
import {
  deleteRequestMetricsFilter,
  filterNameSchema,
  listRequestMetricsFilters,
  putRequestMetricsFilter,
  requestMetricsFilterBodySchema,
} from './request-metrics.js';
import {
  createDirectoryBucket,
  deleteDirectoryBucket,
  deleteDirectoryBucketPolicy,
  emptyDirectoryBucket,
  getDirectoryBucket,
  putDirectoryBucketPolicy,
  setDirectoryBucketEncryption,
  setDirectoryBucketTags,
} from './directory-buckets-service.js';

// The whole name, with "--use1-az4--x-s3", has to fit in S3's 63 characters
const BASE_NAME_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,45}[a-z0-9])$/;

const createDirectoryBucketSchema = z.object({
  baseName: z
    .string()
    .regex(BASE_NAME_PATTERN, 'Use 3 to 47 lowercase letters, numbers and hyphens'),
  availabilityZoneId: z.string().regex(/^[a-z0-9]+-az\d+$/, 'Enter an Availability Zone ID'),
  encryption: encryptionSchema.optional(),
  tags: tagMapSchema.optional(),
});

export const createDirectoryBucketsRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get('/directory-buckets', async (c) =>
      c.json({ buckets: await listDirectoryBuckets(context.s3(), context.region) }),
    )
    .post('/directory-buckets', validate('json', createDirectoryBucketSchema), async (c) =>
      c.json({ bucket: await createDirectoryBucket(context, c.req.valid('json')) }, 201),
    )
    .get('/directory-buckets/:name', async (c) =>
      c.json({ bucket: await getDirectoryBucket(context, c.req.param('name')) }),
    )
    .delete('/directory-buckets/:name', async (c) => {
      await deleteDirectoryBucket(context, c.req.param('name'));
      return c.body(null, 204);
    })
    .post('/directory-buckets/:name/empty', async (c) =>
      c.json({ deletedCount: await emptyDirectoryBucket(context, c.req.param('name')) }),
    )
    .put('/directory-buckets/:name/encryption', validate('json', encryptionSchema), async (c) => {
      await setDirectoryBucketEncryption(context, c.req.param('name'), c.req.valid('json'));
      return c.body(null, 204);
    })
    .put('/directory-buckets/:name/policy', validate('json', policyBodySchema), async (c) => {
      await putDirectoryBucketPolicy(context, c.req.param('name'), c.req.valid('json').policy);
      return c.body(null, 204);
    })
    .delete('/directory-buckets/:name/policy', async (c) => {
      await deleteDirectoryBucketPolicy(context, c.req.param('name'));
      return c.body(null, 204);
    })
    .get('/directory-buckets/:name/lifecycle', async (c) =>
      c.json({ rules: await getDirectoryLifecycleRules(context, c.req.param('name')) }),
    )
    .put(
      '/directory-buckets/:name/lifecycle',
      validate('json', lifecycleRulesBodySchema),
      async (c) => {
        const { rules } = c.req.valid('json');
        await putDirectoryLifecycleRules(context, c.req.param('name'), rules);
        return c.body(null, 204);
      },
    )
    .get('/directory-buckets/:name/metrics', async (c) =>
      c.json({ filters: await listRequestMetricsFilters(context, c.req.param('name')) }),
    )
    .put(
      '/directory-buckets/:name/metrics/:filter',
      validate('param', z.object({ name: z.string(), filter: filterNameSchema })),
      validate('json', requestMetricsFilterBodySchema),
      async (c) => {
        const { name, filter } = c.req.valid('param');
        await putRequestMetricsFilter(context, name, { name: filter, ...c.req.valid('json') });
        return c.body(null, 204);
      },
    )
    .delete('/directory-buckets/:name/metrics/:filter', async (c) => {
      await deleteRequestMetricsFilter(context, c.req.param('name'), c.req.param('filter'));
      return c.body(null, 204);
    })
    .put('/directory-buckets/:name/tags', validate('json', tagsBodySchema), async (c) => {
      await setDirectoryBucketTags(context, c.req.param('name'), c.req.valid('json').tags);
      return c.body(null, 204);
    });
