import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../validation.js';
import type { S3Service } from './s3-service.js';

const bucketNameSchema = z
  .string()
  .min(3)
  .max(63)
  .regex(/^[a-z0-9][a-z0-9.-]*[a-z0-9]$/, 'Bucket names use lowercase letters, numbers, . and -');

const tagsSchema = z.record(z.string().min(1), z.string());

const createBucketSchema = z.object({
  name: bucketNameSchema,
  versioning: z.boolean().optional(),
  objectLock: z.boolean().optional(),
  tags: tagsSchema.optional(),
});
const versioningSchema = z.object({ enabled: z.boolean() });
const bucketTagsSchema = z.object({ tags: tagsSchema });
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

export function createS3Routes(service: S3Service) {
  return new Hono()
    .get('/buckets', async (context) => context.json({ buckets: await service.listBuckets() }))
    .post('/buckets', validate('json', createBucketSchema), async (context) => {
      const input = context.req.valid('json');
      await service.createBucket(input);
      return context.json({ name: input.name }, 201);
    })
    .get('/buckets/:bucket', async (context) =>
      context.json({ bucket: await service.getBucket(context.req.param('bucket')) }),
    )
    .delete('/buckets/:bucket', async (context) => {
      await service.deleteBucket(context.req.param('bucket'));
      return context.body(null, 204);
    })
    .post('/buckets/:bucket/empty', async (context) => {
      const deletedCount = await service.emptyBucket(context.req.param('bucket'));
      return context.json({ deletedCount });
    })
    .get('/buckets/:bucket/properties', async (context) =>
      context.json(await service.getBucketProperties(context.req.param('bucket'))),
    )
    .get('/buckets/:bucket/permissions', async (context) =>
      context.json(await service.getBucketPermissions(context.req.param('bucket'))),
    )
    .put('/buckets/:bucket/versioning', validate('json', versioningSchema), async (context) => {
      await service.setVersioning(context.req.param('bucket'), context.req.valid('json').enabled);
      return context.body(null, 204);
    })
    .put('/buckets/:bucket/tags', validate('json', bucketTagsSchema), async (context) => {
      await service.setBucketTags(context.req.param('bucket'), context.req.valid('json').tags);
      return context.body(null, 204);
    })
    .get('/buckets/:bucket/objects', validate('query', listObjectsSchema), async (context) => {
      const { prefix, continuationToken } = context.req.valid('query');
      const listing = await service.listObjects(
        context.req.param('bucket'),
        prefix,
        continuationToken,
      );
      return context.json(listing);
    })
    .delete('/buckets/:bucket/objects', validate('json', deleteObjectsSchema), async (context) => {
      const { keys, prefixes } = context.req.valid('json');
      const deletedCount = await service.deleteObjects(context.req.param('bucket'), keys, prefixes);
      return context.json({ deletedCount });
    })
    .get('/buckets/:bucket/object', validate('query', objectKeySchema), async (context) => {
      const { key } = context.req.valid('query');
      const object = await service.getObjectMetadata(context.req.param('bucket'), key);
      return context.json({ object });
    })
    .get('/buckets/:bucket/object/download', validate('query', downloadSchema), async (context) => {
      const { key, disposition } = context.req.valid('query');
      const download = await service.downloadObject(context.req.param('bucket'), key);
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
    })
    .put('/buckets/:bucket/object', validate('query', objectKeySchema), async (context) => {
      const { key } = context.req.valid('query');
      const requestBody = context.req.raw.body;
      // A request without a body creates a zero-byte object, which is how folders are made
      const body = requestBody
        ? Readable.fromWeb(requestBody as unknown as NodeReadableStream)
        : new Uint8Array();

      await service.uploadObject(
        context.req.param('bucket'),
        key,
        body,
        context.req.header('Content-Type'),
      );
      return context.json({ key }, 201);
    });
}
