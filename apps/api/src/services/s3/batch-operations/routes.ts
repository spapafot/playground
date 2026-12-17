import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { tagMapSchema, tagsBodySchema } from '../shared/s3-area-common.js';
import type { S3AreaRoutes } from '../shared/s3-area-context.js';
import { createServiceRoleRoutes } from '../shared/service-roles.js';
import {
  createBatchJob,
  getBatchJob,
  listBatchJobs,
  setBatchJobPriority,
  setBatchJobStatus,
  setBatchJobTags,
} from './batch-jobs-service.js';

const MAX_PRIORITY = 2_147_483_647;
const MAX_DESCRIPTION_LENGTH = 256;
const MAX_OBJECT_TAGS = 10;
const COPY_STORAGE_CLASSES = [
  'STANDARD',
  'STANDARD_IA',
  'ONEZONE_IA',
  'INTELLIGENT_TIERING',
  'GLACIER_IR',
  'GLACIER',
  'DEEP_ARCHIVE',
] as const;

const bucketSchema = z.string().min(1);
const optionalText = z.string().min(1).optional();
const prioritySchema = z.number().int().min(0).max(MAX_PRIORITY);

const operationSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('copy'),
    bucket: bucketSchema,
    prefix: optionalText,
    storageClass: z.enum(COPY_STORAGE_CLASSES).optional(),
  }),
  z.object({ type: z.literal('invokeLambda'), functionArn: z.string().startsWith('arn:') }),
  z.object({
    type: z.literal('replaceTags'),
    tags: tagMapSchema.refine((tags) => Object.keys(tags).length <= MAX_OBJECT_TAGS, {
      message: `An object can have up to ${MAX_OBJECT_TAGS} tags`,
    }),
  }),
  z.object({ type: z.literal('deleteTags') }),
]);

const manifestSchema = z.discriminatedUnion('source', [
  z.object({
    source: z.literal('csv'),
    bucket: bucketSchema,
    key: z.string().min(1),
    hasVersionIds: z.boolean(),
  }),
  z.object({
    source: z.literal('generated'),
    bucket: bucketSchema,
    prefix: optionalText,
    suffix: optionalText,
    substring: optionalText,
    createdAfter: z.iso.datetime().optional(),
    createdBefore: z.iso.datetime().optional(),
    outputBucket: bucketSchema.optional(),
  }),
]);

const createBatchJobSchema = z.object({
  description: z.string().trim().min(1).max(MAX_DESCRIPTION_LENGTH).optional(),
  priority: prioritySchema,
  roleArn: z.string().startsWith('arn:'),
  operation: operationSchema,
  manifest: manifestSchema,
  report: z
    .object({
      bucket: bucketSchema,
      prefix: optionalText,
      scope: z.enum(['AllTasks', 'FailedTasksOnly']),
    })
    .optional(),
  tags: tagMapSchema.optional(),
});

const prioritySchemaBody = z.object({ priority: prioritySchema });
const statusSchemaBody = z.object({ status: z.enum(['Ready', 'Cancelled']) });

export const createBatchOperationsRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .route(
      '/batch-operations',
      createServiceRoleRoutes(context, {
        servicePrincipals: ['batchoperations.s3.amazonaws.com'],
        purpose: 'S3 Batch Operations',
      }),
    )
    .get('/batch-jobs', async (c) => c.json({ jobs: await listBatchJobs(context) }))
    .post('/batch-jobs', validate('json', createBatchJobSchema), async (c) =>
      c.json({ job: await createBatchJob(context, c.req.valid('json')) }, 201),
    )
    .get('/batch-jobs/:id', async (c) =>
      c.json({ job: await getBatchJob(context, c.req.param('id')) }),
    )
    .put('/batch-jobs/:id/priority', validate('json', prioritySchemaBody), async (c) => {
      await setBatchJobPriority(context, c.req.param('id'), c.req.valid('json').priority);
      return c.body(null, 204);
    })
    .put('/batch-jobs/:id/status', validate('json', statusSchemaBody), async (c) => {
      await setBatchJobStatus(context, c.req.param('id'), c.req.valid('json').status);
      return c.body(null, 204);
    })
    .put('/batch-jobs/:id/tags', validate('json', tagsBodySchema), async (c) => {
      await setBatchJobTags(context, c.req.param('id'), c.req.valid('json').tags);
      return c.body(null, 204);
    });
