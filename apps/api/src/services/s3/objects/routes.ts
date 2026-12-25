import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { aclGrantsSchema, loadedAclSchema } from '../s3-acl.js';
import type { S3Context } from '../s3-context.js';
import { getObjectAcl, setObjectAcl } from './object-acl.js';
import { getObjectDetails } from './object-details.js';
import { listObjects, listObjectVersions, listVersionsOfObject } from './object-listing.js';
import {
  legalHoldSchema,
  retentionSchema,
  setLegalHold,
  setRetention,
} from './object-protection.js';
import { objectRefSchema } from './object-ref.js';
import { deleteObjects, downloadObject } from './objects-service.js';
import { createPresignedUrl, presignedUrlSchema } from './presigned-url.js';
import { uploadObject, uploadSettingsQuerySchema } from './upload.js';

const listObjectsSchema = z.object({
  prefix: z.string().default(''),
  continuationToken: z.string().optional(),
});
const listVersionsSchema = z.object({
  prefix: z.string().default(''),
  keyMarker: z.string().optional(),
  versionIdMarker: z.string().optional(),
});
const objectKeySchema = z.object({ key: z.string().min(1) });
const uploadSchema = objectKeySchema.extend({ settings: uploadSettingsQuerySchema });
const downloadSchema = objectRefSchema.extend({
  disposition: z.enum(['attachment', 'inline']).default('attachment'),
});
const deleteObjectsSchema = z
  .object({
    keys: z.array(z.string().min(1)).default([]),
    versions: z
      .array(z.object({ key: z.string().min(1), versionId: z.string().min(1) }))
      .default([]),
    // An empty prefix would empty the bucket, which has its own route
    prefixes: z.array(z.string().min(1)).default([]),
  })
  .refine((input) => input.keys.length + input.versions.length + input.prefixes.length > 0, {
    message: 'Provide at least one key, version or prefix',
  });
const objectAclSchema = z.object({
  grants: aclGrantsSchema,
  loaded: loadedAclSchema.optional(),
});

/**
 * Objects: list, details, download, upload, delete and the settings of a single object
 * (/buckets/:bucket/objects, /object-versions and /object).
 */
export function createObjectsRoutes(context: S3Context): Hono {
  const routes = new Hono();

  routes.get('/buckets/:bucket/objects', validate('query', listObjectsSchema), async (c) => {
    const { prefix, continuationToken } = c.req.valid('query');
    return c.json(await listObjects(context, c.req.param('bucket'), prefix, continuationToken));
  });

  routes.delete('/buckets/:bucket/objects', validate('json', deleteObjectsSchema), async (c) =>
    c.json(await deleteObjects(context, c.req.param('bucket'), c.req.valid('json'))),
  );

  routes.get(
    '/buckets/:bucket/object-versions',
    validate('query', listVersionsSchema),
    async (c) => {
      const { prefix, keyMarker, versionIdMarker } = c.req.valid('query');
      const marker = keyMarker
        ? { keyMarker, versionIdMarker: versionIdMarker ?? null }
        : undefined;
      return c.json(await listObjectVersions(context, c.req.param('bucket'), prefix, marker));
    },
  );

  routes.get('/buckets/:bucket/object', validate('query', objectRefSchema), async (c) => {
    const object = { bucket: c.req.param('bucket'), ...c.req.valid('query') };
    return c.json({ object: await getObjectDetails(context, object) });
  });

  routes.get('/buckets/:bucket/object/versions', validate('query', objectKeySchema), async (c) => {
    const { key } = c.req.valid('query');
    return c.json({ versions: await listVersionsOfObject(context, c.req.param('bucket'), key) });
  });

  routes.get('/buckets/:bucket/object/download', validate('query', downloadSchema), async (c) => {
    const { disposition, ...ref } = c.req.valid('query');
    const download = await downloadObject(context, { bucket: c.req.param('bucket'), ...ref });
    const fileName = ref.key.split('/').pop() ?? ref.key;

    const headers = new Headers({
      'Content-Type': download.contentType ?? 'application/octet-stream',
      'Content-Disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      // Stored objects are untrusted content served from the console's own origin
      'Content-Security-Policy': 'sandbox',
      'X-Content-Type-Options': 'nosniff',
    });
    if (download.contentLength !== null) {
      headers.set('Content-Length', String(download.contentLength));
    }
    return new Response(download.body, { headers });
  });

  routes.put('/buckets/:bucket/object', validate('query', uploadSchema), async (c) => {
    const { key, settings } = c.req.valid('query');
    const requestBody = c.req.raw.body;
    // A request without a body creates a zero-byte object, which is how folders are made
    const body = requestBody
      ? Readable.fromWeb(requestBody as unknown as NodeReadableStream)
      : new Uint8Array();

    await uploadObject(context, {
      bucket: c.req.param('bucket'),
      key,
      body,
      contentType: c.req.header('Content-Type'),
      settings,
    });
    return c.json({ key }, 201);
  });

  routes.get('/buckets/:bucket/object/acl', validate('query', objectRefSchema), async (c) => {
    const object = { bucket: c.req.param('bucket'), ...c.req.valid('query') };
    return c.json({ acl: await getObjectAcl(context, object) });
  });

  routes.put(
    '/buckets/:bucket/object/acl',
    validate('query', objectRefSchema),
    validate('json', objectAclSchema),
    async (c) => {
      const object = { bucket: c.req.param('bucket'), ...c.req.valid('query') };
      const { grants, loaded } = c.req.valid('json');
      await setObjectAcl(context, object, grants, loaded);
      return c.body(null, 204);
    },
  );

  routes.put(
    '/buckets/:bucket/object/legal-hold',
    validate('query', objectRefSchema),
    validate('json', legalHoldSchema),
    async (c) => {
      const object = { bucket: c.req.param('bucket'), ...c.req.valid('query') };
      await setLegalHold(context, object, c.req.valid('json').enabled);
      return c.body(null, 204);
    },
  );

  routes.put(
    '/buckets/:bucket/object/retention',
    validate('query', objectRefSchema),
    validate('json', retentionSchema),
    async (c) => {
      const object = { bucket: c.req.param('bucket'), ...c.req.valid('query') };
      await setRetention(context, object, c.req.valid('json'));
      return c.body(null, 204);
    },
  );

  routes.post(
    '/buckets/:bucket/object/presigned-url',
    validate('query', objectRefSchema),
    validate('json', presignedUrlSchema),
    async (c) => {
      const object = { bucket: c.req.param('bucket'), ...c.req.valid('query') };
      const { expiresInSeconds } = c.req.valid('json');
      return c.json(await createPresignedUrl(context, object, expiresInSeconds), 201);
    },
  );

  return routes;
}
