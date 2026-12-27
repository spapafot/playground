import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import { tagsSchema } from '../shared/tags-service.js';
import {
  createPolicy,
  deletePolicy,
  ENFORCEMENT_MODES,
  getPolicy,
  listPolicies,
  updatePolicy,
} from './policies-service.js';
import {
  createPolicyEngine,
  deletePolicyEngine,
  getPolicyEngine,
  listAssociatedGateways,
  listPolicyEngines,
  updatePolicyEngine,
} from './policy-engines-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_DESCRIPTION_LENGTH = 4096;
const MIN_STATEMENT_LENGTH = 35;
const MAX_STATEMENT_LENGTH = 10_000;
const NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,47}$/;

const nameSchema = z
  .string()
  .regex(NAME_PATTERN, 'Start with a letter; use up to 48 letters, numbers and _');
/** The service refuses an empty description, also to remove one. */
const descriptionSchema = z.string().min(1).max(MAX_DESCRIPTION_LENGTH);
const statementSchema = z.string().min(MIN_STATEMENT_LENGTH).max(MAX_STATEMENT_LENGTH);

const createPolicyEngineSchema = z.object({
  name: nameSchema,
  description: descriptionSchema.optional(),
  tags: tagsSchema.optional(),
});

const updatePolicyEngineSchema = z.object({
  description: descriptionSchema,
  loaded: z.object({ description: z.string().nullable() }).optional(),
});

const createPolicySchema = z.object({
  name: nameSchema,
  description: descriptionSchema.optional(),
  enforcementMode: z.enum(ENFORCEMENT_MODES),
  statement: statementSchema,
});

const updatePolicySchema = createPolicySchema
  .omit({ name: true })
  .partial()
  .extend({ loaded: z.object({ updatedAt: z.string().nullable() }).optional() });

/** Policy engines, their policies, and the gateways that name an engine. */
export const createPolicyRoutes: AgentCoreAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/policy-engines', async (c) =>
    c.json({ policyEngines: await listPolicyEngines(context) }),
  );
  routes.post('/policy-engines', validate('json', createPolicyEngineSchema), async (c) =>
    c.json({ policyEngine: await createPolicyEngine(context, c.req.valid('json')) }, HTTP_CREATED),
  );
  routes.get('/policy-engines/:id', async (c) =>
    c.json({ policyEngine: await getPolicyEngine(context, c.req.param('id')) }),
  );
  routes.patch('/policy-engines/:id', validate('json', updatePolicyEngineSchema), async (c) => {
    const { id } = c.req.param();
    return c.json({ policyEngine: await updatePolicyEngine(context, id, c.req.valid('json')) });
  });
  routes.delete('/policy-engines/:id', async (c) => {
    await deletePolicyEngine(context, c.req.param('id'));
    return c.body(null, HTTP_NO_CONTENT);
  });
  routes.get('/policy-engines/:id/gateways', async (c) =>
    c.json({ gateways: await listAssociatedGateways(context, c.req.param('id')) }),
  );

  routes.get('/policy-engines/:id/policies', async (c) =>
    c.json({ policies: await listPolicies(context, c.req.param('id')) }),
  );
  routes.post('/policy-engines/:id/policies', validate('json', createPolicySchema), async (c) => {
    const policy = await createPolicy(context, c.req.param('id'), c.req.valid('json'));
    return c.json({ policy }, HTTP_CREATED);
  });
  routes.get('/policy-engines/:id/policies/:policyId', async (c) => {
    const { id, policyId } = c.req.param();
    return c.json({ policy: await getPolicy(context, id, policyId) });
  });
  routes.patch(
    '/policy-engines/:id/policies/:policyId',
    validate('json', updatePolicySchema),
    async (c) => {
      const { id, policyId } = c.req.param();
      return c.json({ policy: await updatePolicy(context, id, policyId, c.req.valid('json')) });
    },
  );
  routes.delete('/policy-engines/:id/policies/:policyId', async (c) => {
    const { id, policyId } = c.req.param();
    await deletePolicy(context, id, policyId);
    return c.body(null, HTTP_NO_CONTENT);
  });

  return routes;
};
