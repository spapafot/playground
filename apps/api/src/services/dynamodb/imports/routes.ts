import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { accountIdSchema, s3BucketNameSchema, s3PrefixSchema } from '../s3-locations.js';
import {
  billingModeSchema,
  capacitySchema,
  encryptionSchema,
  globalIndexSchema,
  keyAttributeSchema,
  resourceNameSchema,
} from '../tables/table-schemas.js';
import type { ImportsService } from './imports-service.js';

const MAX_GLOBAL_INDEXES = 20;
const MAX_CSV_HEADERS = 1000;
const MAX_HEADER_LENGTH = 65_536;
/** DynamoDB takes a one-character delimiter: comma, tab, colon, semicolon, pipe or space. */
const CSV_DELIMITER = /^[,\t:;| ]$/;

const importSchema = z.object({
  s3Bucket: s3BucketNameSchema,
  s3KeyPrefix: s3PrefixSchema.optional(),
  s3BucketOwner: accountIdSchema.optional(),
  // The emulator answers 501 for Amazon Ion input
  format: z.enum(['CSV', 'DYNAMODB_JSON']),
  compression: z.enum(['NONE', 'GZIP', 'ZSTD']).default('NONE'),
  csvDelimiter: z.string().regex(CSV_DELIMITER, 'Choose a supported delimiter').optional(),
  csvHeaders: z.array(z.string().min(1).max(MAX_HEADER_LENGTH)).max(MAX_CSV_HEADERS).optional(),
  table: z
    .object({
      name: resourceNameSchema,
      partitionKey: keyAttributeSchema,
      sortKey: keyAttributeSchema.optional(),
      billingMode: billingModeSchema.default('PAY_PER_REQUEST'),
      readCapacity: capacitySchema.optional(),
      writeCapacity: capacitySchema.optional(),
      globalIndexes: z.array(globalIndexSchema).max(MAX_GLOBAL_INDEXES).default([]),
      encryption: encryptionSchema.default({ type: 'AWS_OWNED' }),
    })
    .refine(
      (table) =>
        table.billingMode !== 'PROVISIONED' ||
        (table.readCapacity !== undefined && table.writeCapacity !== undefined),
      { message: 'Provisioned capacity needs readCapacity and writeCapacity' },
    )
    .refine((table) => table.sortKey?.name !== table.partitionKey.name, {
      message: 'The sort key must differ from the partition key',
    }),
});

/** Imports from S3 into a new table (/imports). */
export function createImportsRoutes(service: ImportsService): Hono {
  return new Hono()
    .get('/imports', async (context) => context.json({ imports: await service.listImports() }))
    .post('/imports', validate('json', importSchema), async (context) =>
      context.json({ import: await service.importTable(context.req.valid('json')) }, 201),
    )
    .get('/imports/:arn', async (context) =>
      context.json({ import: await service.getImport(context.req.param('arn')) }),
    );
}
