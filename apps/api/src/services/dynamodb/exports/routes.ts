import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { s3BucketNameSchema, s3PrefixSchema, accountIdSchema } from '../s3-locations.js';
import { resourceNameSchema } from '../tables/table-schemas.js';
import type { ExportsService } from './exports-service.js';

const MAX_KMS_KEY_LENGTH = 2048;
const isoTime = z.iso.datetime({ offset: true });

const exportSchema = z
  .object({
    tableName: resourceNameSchema,
    s3Bucket: s3BucketNameSchema,
    s3Prefix: s3PrefixSchema.optional(),
    s3BucketOwner: accountIdSchema.optional(),
    format: z.enum(['DYNAMODB_JSON', 'ION']),
    type: z.enum(['FULL_EXPORT', 'INCREMENTAL_EXPORT']).default('FULL_EXPORT'),
    exportTime: isoTime.optional(),
    incremental: z
      .object({
        fromTime: isoTime,
        toTime: isoTime,
        viewType: z.enum(['NEW_IMAGE', 'NEW_AND_OLD_IMAGES']),
      })
      .refine((period) => period.fromTime < period.toTime, {
        message: 'The start of the export period must be before its end',
      })
      .optional(),
    sseAlgorithm: z.enum(['AES256', 'KMS']).default('AES256'),
    kmsKeyId: z.string().trim().min(1).max(MAX_KMS_KEY_LENGTH).optional(),
  })
  .refine((input) => input.type === 'FULL_EXPORT' || input.incremental !== undefined, {
    message: 'An incremental export needs its period',
  })
  .refine((input) => input.sseAlgorithm === 'AES256' || input.kmsKeyId !== undefined, {
    message: 'SSE-KMS needs kmsKeyId',
  });

/** Exports to S3 (/exports). */
export function createExportsRoutes(service: ExportsService): Hono {
  return new Hono()
    .get('/exports', async (context) => context.json({ exports: await service.listExports() }))
    .post('/exports', validate('json', exportSchema), async (context) =>
      context.json({ export: await service.exportTable(context.req.valid('json')) }, 201),
    )
    .get('/exports/:arn', async (context) =>
      context.json({ export: await service.getExport(context.req.param('arn')) }),
    );
}
