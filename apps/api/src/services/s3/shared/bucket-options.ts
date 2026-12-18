import { ListBucketsCommand } from '@aws-sdk/client-s3';
import { Hono } from 'hono';
import { toIso } from './s3-area-common.js';
import type { S3AreaRoutes } from './s3-area-context.js';

/** GET /s3-buckets, which the web's S3LocationField asks for its "Browse S3" dialog. */
export const createBucketOptionRoutes: S3AreaRoutes = (context) =>
  new Hono().get('/s3-buckets', async (c) => {
    const { Buckets: buckets = [] } = await context.s3().send(new ListBucketsCommand({}));
    return c.json({
      buckets: buckets.map(({ Name, CreationDate }) => ({
        name: Name ?? '',
        createdAt: toIso(CreationDate),
      })),
    });
  });
