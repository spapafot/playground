import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { IamContext } from '../iam-context.js';
import { CONTEXT_KEY_TYPES, getContextKeys, simulate } from './policy-simulator-service.js';

/** IAM's limits for one simulation. */
const MAX_POLICY_LENGTH = 131_072;
const MAX_ACTIONS = 1000;
const MAX_RESOURCES = 1000;
/** `<service>:<action>`, where the action may hold the wildcards IAM accepts. */
const ACTION_PATTERN = /^[a-zA-Z0-9-]+:[a-zA-Z0-9*?]+$/;
const IAM_ENTITY_ARN_PATTERN = /^arn:aws:iam::\d{12}:(user|group|role)\/.+$/;

const policyDocumentSchema = z
  .string()
  .min(1, 'Enter a policy document')
  .max(MAX_POLICY_LENGTH, 'The policy document is too long');

const sourceSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('principal'),
    arn: z.string().regex(IAM_ENTITY_ARN_PATTERN, 'Choose a user, user group or role'),
  }),
  z.object({
    type: z.literal('custom'),
    policies: z.array(policyDocumentSchema).min(1, 'Enter a policy document'),
    permissionsBoundary: policyDocumentSchema.optional(),
  }),
]);

const simulationSchema = z.object({
  source: sourceSchema,
  actions: z
    .array(z.string().regex(ACTION_PATTERN, 'Enter actions as <service>:<action>'))
    .min(1, 'Enter at least one action')
    .max(MAX_ACTIONS),
  resources: z.array(z.string().min(1)).max(MAX_RESOURCES).default([]),
  contextEntries: z
    .array(
      z.object({
        key: z.string().min(1, 'Enter a context key'),
        type: z.enum(CONTEXT_KEY_TYPES),
        values: z.array(z.string()).min(1, 'Enter at least one value'),
      }),
    )
    .default([]),
});

export function createPolicySimulatorRoutes(context: IamContext): Hono {
  const routes = new Hono();
  routes.post('/policy-simulator/simulations', validate('json', simulationSchema), async (c) =>
    c.json({ results: await simulate(context, c.req.valid('json')) }),
  );
  routes.post(
    '/policy-simulator/context-keys',
    validate('json', z.object({ source: sourceSchema })),
    async (c) => c.json({ contextKeys: await getContextKeys(context, c.req.valid('json').source) }),
  );
  return routes;
}
