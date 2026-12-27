import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import { hasOneLogGroupList, logGroupsSchema, ONE_LOG_GROUP_LIST } from '../shared/log-groups.js';
import {
  createEvaluationConfiguration,
  deleteEvaluationConfiguration,
  FILTER_OPERATORS,
  getEvaluationConfiguration,
  listEvaluationConfigurations,
  updateEvaluationConfiguration,
} from './evaluation-configurations-service.js';
import {
  createEvaluator,
  deleteEvaluator,
  EVALUATOR_LEVELS,
  getEvaluator,
  listEvaluators,
  RATING_SCALE_TYPES,
  updateEvaluator,
} from './evaluators-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_DESCRIPTION_LENGTH = 200;
const MAX_LABEL_LENGTH = 100;
const MAX_TEXT_LENGTH = 100_000;
const MAX_TIMEOUT_SECONDS = 300;
const MAX_FILTERS = 5;
const MIN_SAMPLING_PERCENTAGE = 0.01;
const MAX_SAMPLING_PERCENTAGE = 100;
const MAX_SESSION_TIMEOUT_MINUTES = 1440;

// The emulator's patterns (docs/screens/agentcore-identity-memory.md "Emulator behaviour")
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const FUNCTION_ARN_PATTERN = /^arn:aws(-[^:]+)?:lambda:[a-z0-9-]+:[0-9]{12}:function:.+$/;
const ROLE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::([0-9]{12})?:role\/.+$/;

const nameSchema = z
  .string()
  .regex(NAME_PATTERN, 'Start with a letter; use up to 48 letters, numbers and _');
const descriptionSchema = z.string().min(1).max(MAX_DESCRIPTION_LENGTH);
const loadedSchema = z.object({ updatedAt: z.string().nullable() }).optional();
const fractionSchema = z.number().min(0).max(1);

const ratingScaleSchema = z
  .object({
    type: z.enum(RATING_SCALE_TYPES),
    levels: z
      .array(
        z.object({
          label: z.string().min(1).max(MAX_LABEL_LENGTH),
          definition: z.string(),
          value: z.number().min(0).optional(),
        }),
      )
      .min(1),
  })
  .refine(
    ({ type, levels }) =>
      type === 'CATEGORICAL' || levels.every(({ value }) => value !== undefined),
    { message: 'Each level of a numerical scale needs a value', path: ['levels'] },
  );

const judgeChangesSchema = z.object({
  instructions: z.string().min(1).max(MAX_TEXT_LENGTH).optional(),
  modelId: z.string().min(1).optional(),
  maxTokens: z.number().int().min(1).nullable().optional(),
  temperature: fractionSchema.nullable().optional(),
  topP: fractionSchema.nullable().optional(),
  ratingScale: ratingScaleSchema.optional(),
});
const newJudgeSchema = judgeChangesSchema.required({
  instructions: true,
  modelId: true,
  ratingScale: true,
});

const lambdaChangesSchema = z.object({
  functionArn: z.string().regex(FUNCTION_ARN_PATTERN).optional(),
  timeoutSeconds: z.number().int().min(1).max(MAX_TIMEOUT_SECONDS).nullable().optional(),
});
const newLambdaSchema = lambdaChangesSchema.required({ functionArn: true });

const createEvaluatorSchema = z
  .object({
    name: nameSchema,
    description: descriptionSchema.optional(),
    level: z.enum(EVALUATOR_LEVELS),
    judge: newJudgeSchema.optional(),
    lambda: newLambdaSchema.optional(),
  })
  .refine(({ judge, lambda }) => Boolean(judge) !== Boolean(lambda), {
    message: 'Send either a judge or a Lambda function',
    path: ['judge'],
  });

const updateEvaluatorSchema = z.object({
  description: descriptionSchema.optional(),
  level: z.enum(EVALUATOR_LEVELS).optional(),
  judge: judgeChangesSchema.optional(),
  lambda: lambdaChangesSchema.optional(),
  loaded: loadedSchema,
});

const configurationFields = {
  description: descriptionSchema.optional(),
  serviceNames: z.array(z.string().min(1)).length(1).optional(),
  logGroupNames: logGroupsSchema,
  logGroupNamePrefixes: logGroupsSchema,
  evaluatorIds: z.array(z.string().min(1)).min(1).optional(),
  samplingPercentage: z
    .number()
    .min(MIN_SAMPLING_PERCENTAGE)
    .max(MAX_SAMPLING_PERCENTAGE)
    .optional(),
  sessionTimeoutMinutes: z
    .number()
    .int()
    .min(1)
    .max(MAX_SESSION_TIMEOUT_MINUTES)
    .nullable()
    .optional(),
  filters: z
    .array(
      z.object({
        key: z.string().min(1),
        operator: z.enum(FILTER_OPERATORS),
        value: z.union([z.string(), z.number(), z.boolean()]),
      }),
    )
    .max(MAX_FILTERS)
    .optional(),
  roleArn: z.string().regex(ROLE_ARN_PATTERN).optional(),
  isEnabled: z.boolean().optional(),
};

const createConfigurationSchema = z
  .object({ ...configurationFields, name: nameSchema })
  .required({ serviceNames: true, evaluatorIds: true, samplingPercentage: true, roleArn: true })
  .refine(hasOneLogGroupList, ONE_LOG_GROUP_LIST);

const updateConfigurationSchema = z
  .object({ ...configurationFields, loaded: loadedSchema })
  .refine(
    (changes) =>
      (!changes.logGroupNames && !changes.logGroupNamePrefixes) || hasOneLogGroupList(changes),
    ONE_LOG_GROUP_LIST,
  );

/** The built-in and custom evaluators, and the evaluation configurations (online evaluation). */
export const createEvaluationsRoutes: AgentCoreAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/evaluators', async (c) => c.json({ evaluators: await listEvaluators(context) }));
  routes.post('/evaluators', validate('json', createEvaluatorSchema), async (c) =>
    c.json({ evaluator: await createEvaluator(context, c.req.valid('json')) }, HTTP_CREATED),
  );
  routes.get('/evaluators/:id', async (c) =>
    c.json({ evaluator: await getEvaluator(context, c.req.param('id')) }),
  );
  routes.patch('/evaluators/:id', validate('json', updateEvaluatorSchema), async (c) => {
    const { id } = c.req.param();
    return c.json({ evaluator: await updateEvaluator(context, id, c.req.valid('json')) });
  });
  routes.delete('/evaluators/:id', async (c) => {
    await deleteEvaluator(context, c.req.param('id'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get('/evaluation-configurations', async (c) =>
    c.json({ evaluationConfigurations: await listEvaluationConfigurations(context) }),
  );
  routes.post(
    '/evaluation-configurations',
    validate('json', createConfigurationSchema),
    async (c) => {
      const input = c.req.valid('json');
      const evaluationConfiguration = await createEvaluationConfiguration(context, input);
      return c.json({ evaluationConfiguration }, HTTP_CREATED);
    },
  );
  routes.get('/evaluation-configurations/:id', async (c) =>
    c.json({
      evaluationConfiguration: await getEvaluationConfiguration(context, c.req.param('id')),
    }),
  );
  routes.patch(
    '/evaluation-configurations/:id',
    validate('json', updateConfigurationSchema),
    async (c) => {
      const { id } = c.req.param();
      const input = c.req.valid('json');
      return c.json({
        evaluationConfiguration: await updateEvaluationConfiguration(context, id, input),
      });
    },
  );
  routes.delete('/evaluation-configurations/:id', async (c) => {
    await deleteEvaluationConfiguration(context, c.req.param('id'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  return routes;
};
