import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { LightsailContext } from '../lightsail-context.js';
import { resourceNameSchema, tagsInputSchema } from '../lightsail-schemas.js';
import {
  createBucketFolder,
  deleteBucketObjects,
  downloadBucketObject,
  listBucketObjects,
  uploadBucketObject,
} from './bucket-objects-service.js';
import {
  createBucket,
  createBucketAccessKey,
  deleteBucket,
  deleteBucketAccessKey,
  getBucket,
  getBucketMetrics,
  listBucketAccessKeys,
  listBuckets,
  setResourceAccess,
  updateBucket,
  updateBucketBundle,
} from './buckets-service.js';
import { METRIC_RANGE_IDS, metricWindow } from './metric-ranges.js';

/** Lightsail's bucket names: 3 to 54 lower-case letters, digits and hyphens. */
export const BUCKET_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{1,52}[a-z0-9]$/;
const MAX_BUNDLE_ID_LENGTH = 128;
const ACCOUNT_ID_PATTERN = /^\d{12}$/;
// Lightsail grants read-only access to at most 10 other accounts
const MAX_READONLY_ACCOUNTS = 10;
// S3 object keys are at most 1,024 bytes
const MAX_KEY_LENGTH = 1024;
const MAX_DELETED_ENTRIES = 1000;

const bucketNameSchema = z
  .string()
  .regex(
    BUCKET_NAME_PATTERN,
    'Use 3 to 54 lower-case letters, numbers and hyphens, starting and ending with a letter or number',
  );

const bundleIdSchema = z.string().min(1).max(MAX_BUNDLE_ID_LENGTH);

const createBucketSchema = z.object({
  bucketName: bucketNameSchema,
  bundleId: bundleIdSchema,
  enableObjectVersioning: z.boolean().optional(),
  tags: tagsInputSchema.default([]),
});

// The emulator checks the values; a field that it doesn't know would be lost without a word
const corsRuleSchema = z.strictObject({
  id: z.string().optional(),
  allowedMethods: z.array(z.string()),
  allowedOrigins: z.array(z.string()),
  allowedHeaders: z.array(z.string()).optional(),
  exposeHeaders: z.array(z.string()).optional(),
  maxAgeSeconds: z.number().int().optional(),
});

const updateBucketSchema = z
  .object({
    // A rule that is left out stays as it is
    accessRules: z
      .object({
        getObject: z.enum(['private', 'public']).optional(),
        allowPublicOverrides: z.boolean().optional(),
      })
      .optional(),
    // NeverEnabled is a state, not a setting: once turned on, versioning can only be suspended
    versioning: z.enum(['Enabled', 'Suspended']).optional(),
    readonlyAccessAccounts: z
      .array(z.string().regex(ACCOUNT_ID_PATTERN, 'An AWS account ID is 12 digits'))
      .max(MAX_READONLY_ACCOUNTS)
      .refine((accounts) => new Set(accounts).size === accounts.length, {
        message: 'Each account can be listed once',
      })
      .optional(),
    accessLogConfig: z
      .discriminatedUnion('enabled', [
        z.object({ enabled: z.literal(false) }),
        z.object({
          enabled: z.literal(true),
          destination: z.string().min(1),
          prefix: z.string().min(1).optional(),
        }),
      ])
      .optional(),
    corsRules: z.array(corsRuleSchema).optional(),
    /** What the page showed: the access rules, and the accounts to save the difference of. */
    loaded: z
      .object({
        accessRules: z.object({ getObject: z.string(), allowPublicOverrides: z.boolean() }),
        readonlyAccessAccounts: z.array(z.string()),
        accessLogConfig: z.object({
          enabled: z.boolean(),
          destination: z.string().nullable(),
          prefix: z.string().nullable(),
        }),
        corsRules: z.array(corsRuleSchema),
      })
      .partial()
      .optional(),
  })
  .refine(
    (update) =>
      Object.entries(update).some(([name, value]) => name !== 'loaded' && value !== undefined),
    { message: 'Name at least one change' },
  );

const bundleSchema = z.object({ bundleId: bundleIdSchema });

const resourceAccessSchema = z.object({
  resourceName: resourceNameSchema,
  access: z.enum(['allow', 'deny']),
});

const deleteBucketQuerySchema = z.object({
  forceDelete: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

const metricsQuerySchema = z.object({ range: z.enum(METRIC_RANGE_IDS).default('1d') });

const prefixSchema = z.string().max(MAX_KEY_LENGTH);
const objectKeySchema = z.string().min(1).max(MAX_KEY_LENGTH);

const listObjectsQuerySchema = z.object({ prefix: prefixSchema.default('') });
const objectKeyQuerySchema = z.object({ key: objectKeySchema });

const createFolderSchema = z.object({
  /** The folder the new one goes into: "" for the bucket root, else ending in "/". */
  prefix: prefixSchema
    .refine((prefix) => prefix === '' || prefix.endsWith('/'), {
      message: 'A folder prefix ends in /',
    })
    .default(''),
  folderName: z
    .string()
    .trim()
    .min(1)
    .max(MAX_KEY_LENGTH)
    .refine((name) => !name.includes('/'), { message: 'A folder name cannot contain /' }),
});

const deleteObjectsSchema = z
  .object({
    keys: z.array(objectKeySchema).max(MAX_DELETED_ENTRIES).default([]),
    // A folder prefix; an empty one would empty the whole bucket
    prefixes: z.array(objectKeySchema).max(MAX_DELETED_ENTRIES).default([]),
  })
  .refine((body) => body.keys.length + body.prefixes.length > 0, {
    message: 'Name at least one object or folder',
  });

function downloadHeaders(key: string, contentType: string | null, length: number | null) {
  const fileName = key.split('/').pop() || key;
  const headers = new Headers({
    'Content-Type': contentType ?? 'application/octet-stream',
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    // Stored objects are untrusted content served from the console's own origin
    'Content-Security-Policy': 'sandbox',
    'X-Content-Type-Options': 'nosniff',
  });
  if (length !== null) headers.set('Content-Length', String(length));
  return headers;
}

/** Buckets, their access keys and metrics, and their objects through the S3 API. */
export function createBucketsRoutes(context: LightsailContext): Hono {
  const routes = new Hono();

  routes.get('/buckets', async (c) => c.json({ buckets: await listBuckets(context) }));

  routes.post('/buckets', validate('json', createBucketSchema), async (c) => {
    const bucket = await createBucket(context, c.req.valid('json'));
    return c.json({ bucket }, 201);
  });

  routes.get('/buckets/:name', async (c) =>
    c.json({ bucket: await getBucket(context, c.req.param('name')) }),
  );

  routes.patch('/buckets/:name', validate('json', updateBucketSchema), async (c) => {
    await updateBucket(context, c.req.param('name'), c.req.valid('json'));
    return c.body(null, 204);
  });

  routes.delete('/buckets/:name', validate('query', deleteBucketQuerySchema), async (c) => {
    await deleteBucket(context, c.req.param('name'), c.req.valid('query').forceDelete);
    return c.body(null, 204);
  });

  routes.put('/buckets/:name/bundle', validate('json', bundleSchema), async (c) => {
    await updateBucketBundle(context, c.req.param('name'), c.req.valid('json').bundleId);
    return c.body(null, 204);
  });

  routes.get('/buckets/:name/access-keys', async (c) =>
    c.json({ accessKeys: await listBucketAccessKeys(context, c.req.param('name')) }),
  );

  routes.post('/buckets/:name/access-keys', async (c) => {
    const accessKey = await createBucketAccessKey(context, c.req.param('name'));
    // The secret is shown once and must not stay in a browser or proxy cache
    c.header('Cache-Control', 'no-store');
    return c.json({ accessKey }, 201);
  });

  routes.delete('/buckets/:name/access-keys/:accessKeyId', async (c) => {
    await deleteBucketAccessKey(context, c.req.param('name'), c.req.param('accessKeyId'));
    return c.body(null, 204);
  });

  routes.put(
    '/buckets/:name/resource-access',
    validate('json', resourceAccessSchema),
    async (c) => {
      const { resourceName, access } = c.req.valid('json');
      await setResourceAccess(context, c.req.param('name'), resourceName, access);
      return c.body(null, 204);
    },
  );

  routes.get('/buckets/:name/metrics', validate('query', metricsQuerySchema), async (c) => {
    const window = metricWindow(c.req.valid('query').range);
    const metrics = await getBucketMetrics(context, c.req.param('name'), window);
    return c.json({
      metrics,
      startTime: window.startTime.toISOString(),
      endTime: window.endTime.toISOString(),
    });
  });

  routes.get('/buckets/:name/objects', validate('query', listObjectsQuerySchema), async (c) =>
    c.json(await listBucketObjects(context, c.req.param('name'), c.req.valid('query').prefix)),
  );

  routes.put('/buckets/:name/objects', validate('query', objectKeyQuerySchema), async (c) => {
    const { key } = c.req.valid('query');
    const requestBody = c.req.raw.body;
    const body = requestBody
      ? Readable.fromWeb(requestBody as unknown as NodeReadableStream)
      : new Uint8Array();
    await uploadBucketObject(context, c.req.param('name'), key, body, c.req.header('Content-Type'));
    return c.json({ key }, 201);
  });

  routes.delete('/buckets/:name/objects', validate('json', deleteObjectsSchema), async (c) => {
    const { keys, prefixes } = c.req.valid('json');
    const deletedCount = await deleteBucketObjects(context, c.req.param('name'), keys, prefixes);
    return c.json({ deletedCount });
  });

  routes.get(
    '/buckets/:name/objects/download',
    validate('query', objectKeyQuerySchema),
    async (c) => {
      const { key } = c.req.valid('query');
      const download = await downloadBucketObject(context, c.req.param('name'), key);
      return new Response(download.body, {
        headers: downloadHeaders(key, download.contentType, download.contentLength),
      });
    },
  );

  routes.post('/buckets/:name/folders', validate('json', createFolderSchema), async (c) => {
    const { prefix, folderName } = c.req.valid('json');
    const key = `${prefix}${folderName}/`;
    await createBucketFolder(context, c.req.param('name'), key);
    return c.json({ key }, 201);
  });

  return routes;
}
