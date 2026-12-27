import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { BedrockAreaRoutes } from '../bedrock-context.js';
import { saveTagsSchema, tagsSchema } from '../shared/bedrock-tags.js';
import {
  createBatchInferenceJob,
  getBatchInferenceJob,
  listBatchInferenceJobs,
  MODEL_INVOCATION_TYPES,
  stopBatchInferenceJob,
} from './batch-inference-service.js';
import {
  createInferenceProfile,
  deleteInferenceProfile,
  getInferenceProfile,
  INFERENCE_PROFILE_TYPES,
  listInferenceProfiles,
  listInferenceProfileTags,
  setInferenceProfileTags,
} from './inference-profiles-service.js';
import {
  createPromptRouter,
  deletePromptRouter,
  getPromptRouter,
  listPromptRouters,
  PROMPT_ROUTER_TYPES,
} from './prompt-routers-service.js';
import {
  COMMITMENT_TERMS,
  deleteProvisionedThroughput,
  getProvisionedThroughput,
  getProvisionedThroughputTags,
  listProvisionedThroughputs,
  purchaseProvisionedThroughput,
  setProvisionedThroughputTags,
} from './provisioned-throughput-service.js';

const HTTP_CREATED = 201;
const MAX_NAME_LENGTH = 64;
const MAX_DESCRIPTION_LENGTH = 200;
const MAX_ARN_LENGTH = 2048;
const MAX_JOB_NAME_LENGTH = 63;
const MAX_THROUGHPUT_NAME_LENGTH = 63;
const MIN_TIMEOUT_HOURS = 24;
const MAX_TIMEOUT_HOURS = 168;
const MAX_QUALITY_DIFFERENCE = 100;
const QUALITY_DIFFERENCE_STEP = 5;
const ROUTER_MODEL_COUNT = 2;

// Bedrock's patterns for inference profile and prompt router names and profile descriptions
const RESOURCE_NAME_PATTERN = /^([0-9a-zA-Z][ _-]?)+$/;
const DESCRIPTION_PATTERN = /^([0-9a-zA-Z:.][ _-]?)+$/;
const THROUGHPUT_NAME_PATTERN = /^([0-9a-zA-Z][_-]?)+$/;
const JOB_NAME_PATTERN = /^[a-zA-Z0-9]{1,63}(-*[a-zA-Z0-9+\-.]){0,63}$/;
const S3_URI_PATTERN = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9](\/.*)?$/;
const ROLE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::([0-9]{12})?:role\/.+$/;

const resourceNameSchema = z
  .string()
  .max(MAX_NAME_LENGTH)
  .regex(
    RESOURCE_NAME_PATTERN,
    'Use letters, numbers, spaces, hyphens and underscores, one separator at a time',
  );

const descriptionSchema = z
  .string()
  .max(MAX_DESCRIPTION_LENGTH)
  .regex(DESCRIPTION_PATTERN, 'Use letters, numbers, ":", ".", spaces, hyphens and underscores')
  .optional();

const arnSchema = z.string().min(1).max(MAX_ARN_LENGTH).startsWith('arn:', 'Expected an ARN');

const profileTypeQuerySchema = z.object({
  type: z.enum(INFERENCE_PROFILE_TYPES).default('SYSTEM_DEFINED'),
});

const createProfileSchema = z.object({
  name: resourceNameSchema,
  description: descriptionSchema,
  copyFrom: arnSchema,
  tags: tagsSchema.default({}),
});

const routerTypeQuerySchema = z.object({
  type: z.enum(PROMPT_ROUTER_TYPES).default('default'),
});

const createRouterSchema = z
  .object({
    name: resourceNameSchema,
    description: descriptionSchema,
    modelArns: z.array(arnSchema).length(ROUTER_MODEL_COUNT),
    fallbackModelArn: arnSchema,
    responseQualityDifference: z
      .number()
      .int()
      .min(0)
      .max(MAX_QUALITY_DIFFERENCE)
      .multipleOf(QUALITY_DIFFERENCE_STEP),
  })
  .refine((input) => input.modelArns[0] !== input.modelArns[1], {
    message: 'Choose two different models',
    path: ['modelArns'],
  })
  .refine((input) => input.modelArns.includes(input.fallbackModelArn), {
    message: 'The fallback model must be one of the two models',
    path: ['fallbackModelArn'],
  });

const s3UriSchema = z.string().regex(S3_URI_PATTERN, 'Enter an S3 URI such as s3://bucket/prefix/');

const createJobSchema = z.object({
  jobName: z
    .string()
    .max(MAX_JOB_NAME_LENGTH)
    .regex(JOB_NAME_PATTERN, 'Start with a letter or number; use letters, numbers, +, - and .'),
  modelId: z.string().min(1).max(MAX_ARN_LENGTH),
  invocationType: z.enum(MODEL_INVOCATION_TYPES).default('InvokeModel'),
  inputS3Uri: s3UriSchema,
  outputS3Uri: s3UriSchema,
  roleArn: z.string().regex(ROLE_ARN_PATTERN, 'Expected an IAM role ARN'),
  timeoutHours: z.number().int().min(MIN_TIMEOUT_HOURS).max(MAX_TIMEOUT_HOURS).optional(),
});

const purchaseThroughputSchema = z.object({
  name: z
    .string()
    .max(MAX_THROUGHPUT_NAME_LENGTH)
    .regex(
      THROUGHPUT_NAME_PATTERN,
      'Use letters, numbers, hyphens and underscores, one separator at a time',
    ),
  modelId: z.string().min(1).max(MAX_ARN_LENGTH),
  // How many units an account has is for Bedrock to say
  modelUnits: z.number().int().min(1),
  commitmentTerm: z.enum(COMMITMENT_TERMS),
  tags: tagsSchema.default({}),
});

/**
 * Inference profiles, prompt routers, batch inference jobs and Provisioned Throughput. Ids and ARNs travel as one
 * URL-encoded path segment; Hono decodes them.
 */
export const createInferenceRoutes: BedrockAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/inference-profiles', validate('query', profileTypeQuerySchema), async (c) =>
    c.json({
      inferenceProfiles: await listInferenceProfiles(context, c.req.valid('query').type),
    }),
  );
  routes.post('/inference-profiles', validate('json', createProfileSchema), async (c) => {
    const inferenceProfile = await createInferenceProfile(context, c.req.valid('json'));
    return c.json({ inferenceProfile }, HTTP_CREATED);
  });
  routes.get('/inference-profiles/:id', async (c) =>
    c.json({ inferenceProfile: await getInferenceProfile(context, c.req.param('id')) }),
  );
  routes.delete('/inference-profiles/:id', async (c) => {
    await deleteInferenceProfile(context, c.req.param('id'));
    return c.body(null, 204);
  });
  routes.get('/inference-profiles/:id/tags', async (c) =>
    c.json({ tags: await listInferenceProfileTags(context, c.req.param('id')) }),
  );
  routes.put('/inference-profiles/:id/tags', validate('json', saveTagsSchema), async (c) => {
    await setInferenceProfileTags(context, c.req.param('id'), c.req.valid('json'));
    return c.body(null, 204);
  });

  routes.get('/prompt-routers', validate('query', routerTypeQuerySchema), async (c) =>
    c.json({ promptRouters: await listPromptRouters(context, c.req.valid('query').type) }),
  );
  routes.post('/prompt-routers', validate('json', createRouterSchema), async (c) => {
    const promptRouter = await createPromptRouter(context, c.req.valid('json'));
    return c.json({ promptRouter }, HTTP_CREATED);
  });
  routes.get('/prompt-routers/:arn', async (c) =>
    c.json({ promptRouter: await getPromptRouter(context, c.req.param('arn')) }),
  );
  routes.delete('/prompt-routers/:arn', async (c) => {
    await deletePromptRouter(context, c.req.param('arn'));
    return c.body(null, 204);
  });

  routes.get('/batch-inference-jobs', async (c) =>
    c.json({ jobs: await listBatchInferenceJobs(context) }),
  );
  routes.post('/batch-inference-jobs', validate('json', createJobSchema), async (c) => {
    const job = await createBatchInferenceJob(context, c.req.valid('json'));
    return c.json({ job }, HTTP_CREATED);
  });
  routes.get('/batch-inference-jobs/:id', async (c) =>
    c.json({ job: await getBatchInferenceJob(context, c.req.param('id')) }),
  );
  routes.post('/batch-inference-jobs/:id/stop', async (c) => {
    await stopBatchInferenceJob(context, c.req.param('id'));
    return c.body(null, 204);
  });

  routes.get('/provisioned-throughputs', async (c) =>
    c.json({ provisionedThroughputs: await listProvisionedThroughputs(context) }),
  );
  routes.post('/provisioned-throughputs', validate('json', purchaseThroughputSchema), async (c) => {
    const provisionedThroughput = await purchaseProvisionedThroughput(context, c.req.valid('json'));
    return c.json({ provisionedThroughput }, HTTP_CREATED);
  });
  routes.get('/provisioned-throughputs/:arn', async (c) =>
    c.json({
      provisionedThroughput: await getProvisionedThroughput(context, c.req.param('arn')),
    }),
  );
  routes.delete('/provisioned-throughputs/:arn', async (c) => {
    await deleteProvisionedThroughput(context, c.req.param('arn'));
    return c.body(null, 204);
  });
  routes.get('/provisioned-throughputs/:arn/tags', async (c) =>
    c.json({ tags: await getProvisionedThroughputTags(context, c.req.param('arn')) }),
  );
  routes.put('/provisioned-throughputs/:arn/tags', validate('json', saveTagsSchema), async (c) => {
    await setProvisionedThroughputTags(context, c.req.param('arn'), c.req.valid('json'));
    return c.body(null, 204);
  });

  return routes;
};
