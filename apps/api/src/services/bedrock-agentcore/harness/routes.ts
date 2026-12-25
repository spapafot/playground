import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import { resourceArnSchema } from '../shared/tags-service.js';
import { endHarnessSession, invokeHarness } from './harness-invocations-service.js';
import {
  ADDABLE_TOOL_TYPES,
  createHarness,
  deleteHarness,
  getHarness,
  listHarnesses,
  updateHarness,
} from './harnesses-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_MODEL_ID_LENGTH = 2048;
const MIN_SESSION_ID_LENGTH = 33;
const MAX_SESSION_ID_LENGTH = 100;

const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/;
const ROLE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::([0-9]{12})?:role\/.+$/;

const toolSchema = z
  .object({ type: z.enum(ADDABLE_TOOL_TYPES), id: z.string().min(1).optional() })
  .refine(({ type, id }) => type !== 'agentcore_gateway' || id !== undefined, {
    message: 'Name the gateway',
  });

const memorySchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('MANAGED') }),
  z.object({ type: z.literal('EXISTING'), arn: resourceArnSchema }),
  z.object({ type: z.literal('DISABLED') }),
]);

const limitSchema = z.number().int().min(1).optional();

const HARNESS_SETTINGS = {
  roleArn: z.string().regex(ROLE_ARN_PATTERN, 'Expected an IAM role ARN'),
  modelId: z.string().min(1).max(MAX_MODEL_ID_LENGTH),
  systemPrompt: z.string().optional(),
  maxIterations: limitSchema,
  maxTokens: limitSchema,
  timeoutSeconds: limitSchema,
};

const createHarnessSchema = z.object({
  ...HARNESS_SETTINGS,
  name: z
    .string()
    .regex(NAME_PATTERN, 'Start with a letter; use letters, numbers and underscores, up to 40'),
  tools: z.array(toolSchema).default([]),
  memory: memorySchema.default({ type: 'MANAGED' }),
});

/** Only what the user changed. */
const updateHarnessSchema = z.object({
  ...HARNESS_SETTINGS,
  roleArn: HARNESS_SETTINGS.roleArn.optional(),
  modelId: HARNESS_SETTINGS.modelId.optional(),
  tools: z
    .object({
      add: z.array(toolSchema).default([]),
      remove: z.array(z.string()).default([]),
    })
    .optional(),
  memory: memorySchema.optional(),
  /** What the page was opened with, as the harness route answers it. */
  loaded: z
    .object({
      model: z.record(z.string(), z.unknown()).nullish(),
      systemPrompt: z.string().optional(),
      memory: z.record(z.string(), z.unknown()).nullish(),
    })
    .optional(),
});

const deleteQuerySchema = z.object({ withManagedMemory: z.enum(['true', 'false']).optional() });

const sessionIdSchema = z
  .string()
  .min(MIN_SESSION_ID_LENGTH, `Use at least ${MIN_SESSION_ID_LENGTH} characters`)
  .max(MAX_SESSION_ID_LENGTH);

const invocationSchema = z
  .object({
    sessionId: sessionIdSchema,
    text: z.string().min(1).optional(),
    toolResults: z.array(z.object({ toolUseId: z.string().min(1), text: z.string() })).optional(),
  })
  .refine(({ text, toolResults }) => text !== undefined || (toolResults?.length ?? 0) > 0, {
    message: 'Send a text or the result of a tool',
  });

const sessionParamsSchema = z.object({ id: z.string(), sessionId: sessionIdSchema });

/** Harnesses: agents that AgentCore runs from a model, a prompt and tools. */
export const createHarnessRoutes: AgentCoreAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/harnesses', async (c) => c.json({ harnesses: await listHarnesses(context) }));
  routes.post('/harnesses', validate('json', createHarnessSchema), async (c) =>
    c.json({ harness: await createHarness(context, c.req.valid('json')) }, HTTP_CREATED),
  );
  routes.get('/harnesses/:id', async (c) =>
    c.json({ harness: await getHarness(context, c.req.param('id')) }),
  );
  routes.patch('/harnesses/:id', validate('json', updateHarnessSchema), async (c) =>
    c.json({ harness: await updateHarness(context, c.req.param('id'), c.req.valid('json')) }),
  );
  routes.delete('/harnesses/:id', validate('query', deleteQuerySchema), async (c) => {
    const withManagedMemory = c.req.valid('query').withManagedMemory === 'true';
    await deleteHarness(context, c.req.param('id'), withManagedMemory);
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.post('/harnesses/:id/invocations', validate('json', invocationSchema), async (c) =>
    c.json({ answer: await invokeHarness(context, c.req.param('id'), c.req.valid('json')) }),
  );
  routes.delete(
    '/harnesses/:id/sessions/:sessionId',
    validate('param', sessionParamsSchema),
    async (c) => {
      const { id, sessionId } = c.req.valid('param');
      await endHarnessSession(context, id, sessionId);
      return c.body(null, HTTP_NO_CONTENT);
    },
  );

  return routes;
};
