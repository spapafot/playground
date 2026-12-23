import { ListBucketsCommand } from '@aws-sdk/client-s3';
import { Hono } from 'hono';
import type { Ec2Context } from '../ec2-context.js';

/** The buckets for the "Browse S3" dialog of the web's S3LocationField. */
export function createS3BucketsRoutes(context: Pick<Ec2Context, 's3'>): Hono {
  return new Hono().get('/', async (c) => {
    const { Buckets: buckets = [] } = await context.s3().send(new ListBucketsCommand({}));
    return c.json({
      buckets: buckets.map(({ Name, CreationDate }) => ({
        name: Name ?? '',
        createdAt: CreationDate?.toISOString() ?? null,
      })),
    });
  });
}
