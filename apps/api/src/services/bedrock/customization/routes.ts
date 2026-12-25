import { DataRetentionMode } from '@aws-sdk/client-bedrock';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { BedrockAreaRoutes } from '../bedrock-context.js';
import { kmsKeyArnSchema } from '../shared/kms-key-arn.js';
import {
  createCustomizationJob,
  deleteCustomModel,
  getCustomizationJob,
  getCustomModel,
  listCustomizationJobs,
  listCustomModels,
  stopCustomizationJob,
} from './custom-models-service.js';
import { getDataRetention, putDataRetention } from './data-retention-service.js';
import {
  deleteInvocationLogging,
  getInvocationLogging,
  listLogGroups,
  putInvocationLogging,
} from './invocation-logging-service.js';
import { copyCustomModel, listModelCopyJobs } from './model-copy-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_NAME_LENGTH = 63;
const MAX_IDENTIFIER_LENGTH = 2048;
const MAX_HYPERPARAMETER_LENGTH = 64;
const MAX_LOG_GROUP_NAME_LENGTH = 512;

// Bedrock's patterns for customization job names, custom model names, S3 URIs and role ARNs
const JOB_NAME_PATTERN = /^[a-zA-Z0-9](-*[a-zA-Z0-9+\-.])*$/;
const MODEL_NAME_PATTERN = /^([0-9a-zA-Z][_-]?)+$/;
const S3_URI_PATTERN = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9](\/.*)?$/;
const ROLE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::([0-9]{12})?:role\/.+$/;
const HYPERPARAMETER_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9]*$/;
const SUBNET_ID_PATTERN = /^subnet-[0-9a-zA-Z]+$/;
const SECURITY_GROUP_ID_PATTERN = /^sg-[0-9a-zA-Z]+$/;
const MAX_SUBNETS = 16;
const MAX_SECURITY_GROUPS = 5;
// Bedrock's rules for the request metadata filters of a distillation job
const METADATA_KEY_PATTERN = /^[a-zA-Z0-9\s._:/=+$@-]{1,256}$/;
const METADATA_VALUE_PATTERN = /^[a-zA-Z0-9\s._:/=+$@-]{0,256}$/;
const MAX_METADATA_FILTERS = 16;
// CloudWatch Logs' pattern for log group names
const LOG_GROUP_NAME_PATTERN = /^[.\-_/#A-Za-z0-9]+$/;

const s3UriSchema = z.string().regex(S3_URI_PATTERN, 'Enter an S3 URI such as s3://bucket/prefix/');
const roleArnSchema = z.string().regex(ROLE_ARN_PATTERN, 'Expected an IAM role ARN');

const customModelNameSchema = z
  .string()
  .max(MAX_NAME_LENGTH)
  .regex(
    MODEL_NAME_PATTERN,
    'Use letters, numbers, hyphens and underscores, one separator at a time',
  );

const copyModelSchema = z.object({
  targetModelName: customModelNameSchema,
  kmsKeyArn: kmsKeyArnSchema.optional(),
});

/** Bedrock's limits: up to 16 subnets and 5 security groups, both needed. */
const jobVpcSchema = z.object({
  subnetIds: z.array(z.string().regex(SUBNET_ID_PATTERN)).min(1).max(MAX_SUBNETS),
  securityGroupIds: z
    .array(z.string().regex(SECURITY_GROUP_ID_PATTERN))
    .min(1)
    .max(MAX_SECURITY_GROUPS),
});

const commonJobSchema = z.object({
  jobName: z
    .string()
    .max(MAX_NAME_LENGTH)
    .regex(JOB_NAME_PATTERN, 'Start with a letter or number; use letters, numbers, +, - and .'),
  customModelName: customModelNameSchema,
  baseModelIdentifier: z.string().min(1).max(MAX_IDENTIFIER_LENGTH),
  roleArn: roleArnSchema,
  outputDataS3Uri: s3UriSchema,
  kmsKeyArn: kmsKeyArnSchema.optional(),
  vpc: jobVpcSchema.optional(),
});

const fineTuningJobSchema = commonJobSchema.extend({
  customizationType: z.literal('FINE_TUNING'),
  trainingDataS3Uri: s3UriSchema,
  validationDataS3Uri: s3UriSchema.optional(),
  hyperParameters: z
    .record(
      z.string().regex(HYPERPARAMETER_NAME_PATTERN).max(MAX_HYPERPARAMETER_LENGTH),
      z.string().min(1).max(MAX_HYPERPARAMETER_LENGTH),
    )
    .default({}),
});

const invocationLogsSchema = z.object({
  s3Uri: s3UriSchema,
  usesResponses: z.boolean(),
  metadataFilters: z
    .array(
      z.object({
        key: z.string().regex(METADATA_KEY_PATTERN),
        condition: z.enum(['equals', 'notEquals']),
        value: z.string().regex(METADATA_VALUE_PATTERN),
      }),
    )
    .max(MAX_METADATA_FILTERS),
});

const distillationJobSchema = commonJobSchema.extend({
  customizationType: z.literal('DISTILLATION'),
  teacherModelIdentifier: z.string().min(1).max(MAX_IDENTIFIER_LENGTH),
  maxResponseLength: z.number().int().min(1),
  trainingData: z.union([
    z.strictObject({ s3Uri: s3UriSchema }),
    z.strictObject({ invocationLogs: invocationLogsSchema }),
  ]),
});

const createJobSchema = z.discriminatedUnion('customizationType', [
  fineTuningJobSchema,
  distillationJobSchema,
]);

const dataRetentionSchema = z.object({ mode: z.enum(DataRetentionMode) });

/** The settings as GET /invocation-logging answers them; null while logging is off. */
const loadedInvocationLoggingSchema = z
  .object({
    s3Uri: z.string().nullable(),
    cloudWatch: z
      .object({
        logGroupName: z.string(),
        roleArn: z.string(),
        largeDataS3Uri: z.string().nullable(),
      })
      .nullable(),
    dataTypes: z.object({
      text: z.boolean(),
      image: z.boolean(),
      embedding: z.boolean(),
      video: z.boolean(),
      audio: z.boolean(),
    }),
  })
  .nullable();

const invocationLoggingSchema = z
  .object({
    loaded: loadedInvocationLoggingSchema.optional(),
    s3Uri: s3UriSchema.nullable(),
    cloudWatch: z
      .object({
        logGroupName: z
          .string()
          .max(MAX_LOG_GROUP_NAME_LENGTH)
          .regex(LOG_GROUP_NAME_PATTERN, 'Expected a log group name'),
        roleArn: roleArnSchema,
        largeDataS3Uri: s3UriSchema.nullable(),
      })
      .nullable(),
    dataTypes: z.object({
      text: z.boolean(),
      image: z.boolean(),
      embedding: z.boolean(),
      video: z.boolean(),
      audio: z.boolean().default(false),
    }),
  })
  .refine((input) => input.s3Uri !== null || input.cloudWatch !== null, {
    message: 'Choose at least one logging destination',
    path: ['s3Uri'],
  });

/**
 * Custom models, model customization jobs and the model invocation logging settings. Model and
 * job ARNs hold ":" and "/", so each travels as one URL-encoded path segment; Hono decodes it.
 */
export const createCustomizationRoutes: BedrockAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/custom-models', async (c) =>
    c.json({ customModels: await listCustomModels(context) }),
  );
  routes.get('/custom-models/:modelArn', async (c) =>
    c.json({ customModel: await getCustomModel(context, c.req.param('modelArn')) }),
  );
  routes.delete('/custom-models/:modelArn', async (c) => {
    await deleteCustomModel(context, c.req.param('modelArn'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.post('/custom-models/:modelArn/copy', validate('json', copyModelSchema), async (c) => {
    const copyJob = await copyCustomModel(context, c.req.param('modelArn'), c.req.valid('json'));
    return c.json({ copyJob }, HTTP_CREATED);
  });
  routes.get('/model-copy-jobs', async (c) =>
    c.json({ copyJobs: await listModelCopyJobs(context) }),
  );

  routes.get('/customization-jobs', async (c) =>
    c.json({ jobs: await listCustomizationJobs(context) }),
  );
  routes.post('/customization-jobs', validate('json', createJobSchema), async (c) => {
    const job = await createCustomizationJob(context, c.req.valid('json'));
    return c.json({ job }, HTTP_CREATED);
  });
  routes.get('/customization-jobs/:jobArn', async (c) =>
    c.json({ job: await getCustomizationJob(context, c.req.param('jobArn')) }),
  );
  routes.post('/customization-jobs/:jobArn/stop', async (c) => {
    await stopCustomizationJob(context, c.req.param('jobArn'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get('/invocation-logging', async (c) =>
    c.json({ loggingConfig: await getInvocationLogging(context) }),
  );
  routes.put('/invocation-logging', validate('json', invocationLoggingSchema), async (c) => {
    await putInvocationLogging(context, c.req.valid('json'));
    return c.body(null, HTTP_NO_CONTENT);
  });
  routes.delete('/invocation-logging', async (c) => {
    await deleteInvocationLogging(context);
    return c.body(null, HTTP_NO_CONTENT);
  });
  routes.get('/invocation-logging/log-groups', async (c) =>
    c.json({ logGroups: await listLogGroups(context) }),
  );

  routes.get('/data-retention', async (c) =>
    c.json({ dataRetention: await getDataRetention(context) }),
  );
  routes.put('/data-retention', validate('json', dataRetentionSchema), async (c) => {
    await putDataRetention(context, c.req.valid('json').mode);
    return c.body(null, HTTP_NO_CONTENT);
  });

  return routes;
};
