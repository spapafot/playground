import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { S3Context } from '../s3-context.js';
import {
  deleteObjects,
  downloadObject,
  getObjectMetadata,
  listObjects,
  uploadObject,
} from './objects-service.js';

const listObjectsSchema = z.object({
  prefix: z.string().default(''),
  continuationToken: z.string().optional(),
});
const objectKeySchema = z.object({ key: z.string().min(1) });
const downloadSchema = objectKeySchema.extend({
  disposition: z.enum(['attachment', 'inline']).default('attachment'),
});
const deleteObjectsSchema = z
  .object({
    keys: z.array(z.string().min(1)).default([]),
    // An empty prefix would empty the bucket, which has its own route
    prefixes: z.array(z.string().min(1)).default([]),
  })
  .refine((input) => input.keys.length + input.prefixes.length > 0, {
    message: 'Provide at least one key or prefix',
  });

/** Objects: list, details, download, upload and delete (/buckets/:bucket/objects and /object). */
export function createObjectsRoutes(context: S3Context): Hono {
  const routes = new Hono();

  routes.get('/buckets/:bucket/objects', validate('query', listObjectsSchema), async (c) => {
    const { prefix, continuationToken } = c.req.valid('query');
    return c.json(await listObjects(context, c.req.param('bucket'), prefix, continuationToken));
  });

  routes.delete('/buckets/:bucket/objects', validate('json', deleteObjectsSchema), async (c) => {
    const { keys, prefixes } = c.req.valid('json');
    const deletedCount = await deleteObjects(context, c.req.param('bucket'), keys, prefixes);
    return c.json({ deletedCount });
  });

  routes.get('/buckets/:bucket/object', validate('query', objectKeySchema), async (c) => {
    const { key } = c.req.valid('query');
    return c.json({ object: await getObjectMetadata(context, c.req.param('bucket'), key) });
  });

  routes.get('/buckets/:bucket/object/download', validate('query', downloadSchema), async (c) => {
    const { key, disposition } = c.req.valid('query');
    const download = await downloadObject(context, c.req.param('bucket'), key);
    const fileName = key.split('/').pop() ?? key;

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

  routes.put('/buckets/:bucket/object', validate('query', objectKeySchema), async (c) => {
    const { key } = c.req.valid('query');
    const requestBody = c.req.raw.body;
    // A request without a body creates a zero-byte object, which is how folders are made
    const body = requestBody
      ? Readable.fromWeb(requestBody as unknown as NodeReadableStream)
      : new Uint8Array();

    await uploadObject(context, c.req.param('bucket'), key, body, c.req.header('Content-Type'));
    return c.json({ key }, 201);
  });

  return routes;
}
