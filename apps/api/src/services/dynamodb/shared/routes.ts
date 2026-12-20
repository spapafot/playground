import { ListBucketsCommand } from '@aws-sdk/client-s3';
import { Hono } from 'hono';
import type { DynamodbContext } from '../dynamodb-context.js';

export interface S3BucketOption {
  name: string;
  createdAt: string | null;
}

/** The buckets for the "Browse S3" dialog of exports, imports and bulk put items. */
export async function listS3Buckets(context: DynamodbContext): Promise<S3BucketOption[]> {
  const response = await context.s3().send(new ListBucketsCommand({}));
  return (response.Buckets ?? []).map((bucket) => ({
    name: bucket.Name ?? '',
    createdAt: bucket.CreationDate?.toISOString() ?? null,
  }));
}

/** Lookups other services' data for DynamoDB forms (/s3-buckets). */
export function createSharedRoutes(context: DynamodbContext): Hono {
  return new Hono().get('/s3-buckets', async (c) =>
    c.json({ buckets: await listS3Buckets(context) }),
  );
}
