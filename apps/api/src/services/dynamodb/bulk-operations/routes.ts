import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { s3BucketNameSchema, s3PrefixSchema } from '../s3-locations.js';
import { resourceNameSchema } from '../tables/table-schemas.js';
import type { BulkOperationsService } from './bulk-operations-service.js';

// DynamoDB refuses a lower write limit for a bulk operation
const MIN_WRITE_REQUEST_UNITS = 1024;

const bulkPutSchema = z.object({
  tableName: resourceNameSchema,
  inputBucket: s3BucketNameSchema,
  inputPrefix: s3PrefixSchema.optional(),
  // The emulator answers 501 for Amazon Ion input
  inputFormat: z.literal('DYNAMODB_JSON'),
  compression: z.enum(['NONE', 'GZIP', 'ZSTD']).default('NONE'),
  outputBucket: s3BucketNameSchema,
  outputPrefix: s3PrefixSchema.optional(),
  outputTypes: z.array(z.enum(['ERROR', 'CONDITION_CHECK_FAILURE'])).min(1),
  maxWriteRequestUnits: z.number().int().min(MIN_WRITE_REQUEST_UNITS).optional(),
  performanceTier: z.enum(['STANDARD', 'ACCELERATED']).default('STANDARD'),
});

/** Bulk put items from S3 (/bulk-operations). */
export function createBulkOperationsRoutes(service: BulkOperationsService): Hono {
  return new Hono()
    .get('/bulk-operations', async (context) =>
      context.json({ operations: await service.listBulkOperations() }),
    )
    .post('/bulk-operations', validate('json', bulkPutSchema), async (context) =>
      context.json({ operation: await service.startBulkPut(context.req.valid('json')) }, 201),
    )
    .get('/bulk-operations/:arn', async (context) =>
      context.json({ operation: await service.getBulkOperation(context.req.param('arn')) }),
    )
    .post('/bulk-operations/:arn/cancel', async (context) => {
      await service.cancelBulkOperation(context.req.param('arn'));
      return context.body(null, 204);
    });
}
