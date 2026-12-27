import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import {
  createAbTest,
  deleteAbTest,
  EXECUTION_STATUSES,
  getAbTest,
  listAbTests,
  updateAbTest,
} from './ab-tests-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_DESCRIPTION_LENGTH = 200;
const MAX_TARGET_PATH_LENGTH = 500;
const MAX_TREATMENT_PERCENTAGE = 99;

// The emulator's patterns (docs/screens/agentcore-optimizations.md "Emulator behaviour")
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const ROLE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::([0-9]{12})?:role\/.+$/;
const BUNDLE_ARN_PATTERN = /^arn:[^:]+:bedrock-agentcore:[^:]+:[0-9]{12}:configuration-bundle\/.+$/;
const EVALUATION_ARN_PATTERN =
  /^arn:[^:]+:bedrock-agentcore:[^:]+:[0-9]{12}:online-evaluation-config\/.+$/;

const target = { targetName: z.string().min(1) };
const bundle = {
  bundleArn: z.string().regex(BUNDLE_ARN_PATTERN),
  versionId: z.string().min(1),
};
const candidateSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('TARGET'), ...target }),
  z.object({ type: z.literal('BUNDLE'), ...bundle }),
  z.object({ type: z.literal('TARGET_AND_BUNDLE'), ...target, ...bundle }),
]);

const evaluationArnSchema = z.string().regex(EVALUATION_ARN_PATTERN).nullable();
const evaluationSchema = z
  .object({
    sharedArn: evaluationArnSchema,
    controlArn: evaluationArnSchema,
    treatmentArn: evaluationArnSchema,
  })
  .refine(
    ({ sharedArn, controlArn, treatmentArn }) =>
      sharedArn ? !controlArn && !treatmentArn : Boolean(controlArn && treatmentArn),
    { message: 'Send one configuration for both variants, or one for each' },
  );

const settings = {
  name: z.string().regex(NAME_PATTERN, 'Start with a letter; use up to 48 letters, numbers and _'),
  description: z.string().min(1).max(MAX_DESCRIPTION_LENGTH).optional(),
  variants: z.object({
    control: candidateSchema,
    treatment: candidateSchema,
    treatmentPercentage: z.number().int().min(1).max(MAX_TREATMENT_PERCENTAGE),
  }),
  targetPath: z.string().min(1).max(MAX_TARGET_PATH_LENGTH).nullable().optional(),
  evaluation: evaluationSchema,
  roleArn: z.string().regex(ROLE_ARN_PATTERN),
};

const createSchema = z.object({
  ...settings,
  gatewayId: z.string().min(1),
  isStarted: z.boolean().optional(),
});

/** What the page was opened with can hold values that no form sends, such as a missing variant. */
const storedTarget = { targetName: z.string() };
const storedBundle = { bundleArn: z.string(), versionId: z.string() };
const storedCandidateSchema = z
  .discriminatedUnion('type', [
    z.object({ type: z.literal('TARGET'), ...storedTarget }),
    z.object({ type: z.literal('BUNDLE'), ...storedBundle }),
    z.object({ type: z.literal('TARGET_AND_BUNDLE'), ...storedTarget, ...storedBundle }),
  ])
  .nullable();
const storedText = z.string().nullable();
const loadedSchema = z
  .object({
    name: z.string(),
    description: storedText,
    variants: z.object({
      control: storedCandidateSchema,
      treatment: storedCandidateSchema,
      treatmentPercentage: z.number(),
    }),
    targetPath: storedText,
    evaluation: z.object({
      sharedArn: storedText,
      controlArn: storedText,
      treatmentArn: storedText,
    }),
    roleArn: storedText,
    executionStatus: storedText,
  })
  .partial();

const updateSchema = z.object({
  ...z.object(settings).partial().shape,
  executionStatus: z.enum(EXECUTION_STATUSES).optional(),
  loaded: loadedSchema.optional(),
});

/** The A/B tests of the Optimizations page. */
export const createOptimizationsRoutes: AgentCoreAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/ab-tests', async (c) => c.json({ abTests: await listAbTests(context) }));
  routes.post('/ab-tests', validate('json', createSchema), async (c) =>
    c.json({ abTest: await createAbTest(context, c.req.valid('json')) }, HTTP_CREATED),
  );
  routes.get('/ab-tests/:id', async (c) =>
    c.json({ abTest: await getAbTest(context, c.req.param('id')) }),
  );
  routes.patch('/ab-tests/:id', validate('json', updateSchema), async (c) => {
    const { id } = c.req.param();
    return c.json({ abTest: await updateAbTest(context, id, c.req.valid('json')) });
  });
  routes.delete('/ab-tests/:id', async (c) => {
    await deleteAbTest(context, c.req.param('id'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  return routes;
};
