import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { BedrockAreaRoutes } from '../bedrock-context.js';
import { saveTagsSchema } from '../shared/bedrock-tags.js';
import {
  cancelBuildWorkflow,
  createPolicy,
  createPolicyVersion,
  deletePolicy,
  getBuildWorkflow,
  getPolicy,
  getPolicyDefinition,
  getPolicyTags,
  listBuildWorkflows,
  listPolicies,
  listPolicyVersions,
  setPolicyTags,
  startBuildWorkflow,
  updatePolicy,
  updatePolicyDefinition,
} from './automated-reasoning-service.js';
import {
  deleteBuildWorkflow,
  getBuildResults,
  getSourceDocument,
} from './automated-reasoning-results-service.js';
import {
  applyGuardrail,
  createGuardrail,
  createGuardrailVersion,
  deleteGuardrail,
  deleteGuardrailVersion,
  getGuardrail,
  getGuardrailTags,
  listGuardrails,
  listGuardrailVersions,
  setGuardrailTags,
  updateGuardrail,
} from './guardrails-service.js';
import { createPolicyAnnotationsRoutes } from './policy-annotations-routes.js';
import { createPolicyTestsRoutes } from './policy-tests-routes.js';
import {
  applyGuardrailSchema,
  createGuardrailSchema,
  createGuardrailVersionSchema,
  createPolicySchema,
  createPolicyVersionSchema,
  deleteBuildWorkflowQuerySchema,
  deletePolicyQuerySchema,
  guardrailVersionParamSchema,
  guardrailVersionQuerySchema,
  startBuildWorkflowSchema,
  updateGuardrailSchema,
  updatePolicyDefinitionSchema,
  updatePolicySchema,
} from './safeguards-schemas.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

/**
 * Guardrails and Automated Reasoning policies. Guardrails take their id or ARN; policies take
 * their 12-character id (the service looks up the ARN every operation needs).
 */
export const createSafeguardsRoutes: BedrockAreaRoutes = (context) => {
  const routes = new Hono();
  const policyPath = '/automated-reasoning-policies/:id';
  const buildPath = `${policyPath}/build-workflows/:workflowId` as const;

  routes.get('/guardrails', async (c) => c.json({ guardrails: await listGuardrails(context) }));

  routes.post('/guardrails', validate('json', createGuardrailSchema), async (c) => {
    const guardrail = await createGuardrail(context, c.req.valid('json'));
    return c.json({ guardrail }, HTTP_CREATED);
  });

  routes.get('/guardrails/:id', validate('query', guardrailVersionQuerySchema), async (c) =>
    c.json({
      guardrail: await getGuardrail(context, c.req.param('id'), c.req.valid('query').version),
    }),
  );

  routes.patch('/guardrails/:id', validate('json', updateGuardrailSchema), async (c) =>
    c.json({ guardrail: await updateGuardrail(context, c.req.param('id'), c.req.valid('json')) }),
  );

  routes.delete('/guardrails/:id', async (c) => {
    await deleteGuardrail(context, c.req.param('id'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get('/guardrails/:id/versions', async (c) =>
    c.json({ versions: await listGuardrailVersions(context, c.req.param('id')) }),
  );

  routes.post(
    '/guardrails/:id/versions',
    validate('json', createGuardrailVersionSchema),
    async (c) => {
      const version = await createGuardrailVersion(
        context,
        c.req.param('id'),
        c.req.valid('json').description,
      );
      return c.json({ version }, HTTP_CREATED);
    },
  );

  routes.delete(
    '/guardrails/:id/versions/:version',
    validate('param', guardrailVersionParamSchema),
    async (c) => {
      const { id, version } = c.req.valid('param');
      await deleteGuardrailVersion(context, id, version);
      return c.body(null, HTTP_NO_CONTENT);
    },
  );

  routes.get('/guardrails/:id/tags', async (c) =>
    c.json({ tags: await getGuardrailTags(context, c.req.param('id')) }),
  );

  routes.put('/guardrails/:id/tags', validate('json', saveTagsSchema), async (c) => {
    await setGuardrailTags(context, c.req.param('id'), c.req.valid('json'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.post('/guardrails/:id/apply', validate('json', applyGuardrailSchema), async (c) =>
    c.json({ result: await applyGuardrail(context, c.req.param('id'), c.req.valid('json')) }),
  );

  routes.get('/automated-reasoning-policies', async (c) =>
    c.json({ policies: await listPolicies(context) }),
  );

  routes.post('/automated-reasoning-policies', validate('json', createPolicySchema), async (c) => {
    const policy = await createPolicy(context, c.req.valid('json'));
    return c.json({ policy }, HTTP_CREATED);
  });

  routes.get(policyPath, async (c) =>
    c.json({ policy: await getPolicy(context, c.req.param('id')) }),
  );

  routes.patch(policyPath, validate('json', updatePolicySchema), async (c) =>
    c.json({ policy: await updatePolicy(context, c.req.param('id'), c.req.valid('json')) }),
  );

  routes.delete(policyPath, validate('query', deletePolicyQuerySchema), async (c) => {
    await deletePolicy(context, c.req.param('id'), c.req.valid('query').force === 'true');
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get(`${policyPath}/definition`, async (c) =>
    c.json({ definition: await getPolicyDefinition(context, c.req.param('id')) }),
  );

  routes.put(
    `${policyPath}/definition`,
    validate('json', updatePolicyDefinitionSchema),
    async (c) => {
      const { definition, loaded } = c.req.valid('json');
      await updatePolicyDefinition(context, c.req.param('id'), definition, loaded);
      return c.body(null, HTTP_NO_CONTENT);
    },
  );

  routes.get(`${policyPath}/build-workflows`, async (c) =>
    c.json({ buildWorkflows: await listBuildWorkflows(context, c.req.param('id')) }),
  );

  routes.post(
    `${policyPath}/build-workflows`,
    validate('json', startBuildWorkflowSchema),
    async (c) => {
      const buildWorkflow = await startBuildWorkflow(
        context,
        c.req.param('id'),
        c.req.valid('json'),
      );
      return c.json({ buildWorkflow }, HTTP_CREATED);
    },
  );

  routes.get(buildPath, async (c) =>
    c.json({
      buildWorkflow: await getBuildWorkflow(context, c.req.param('id'), c.req.param('workflowId')),
    }),
  );

  routes.delete(buildPath, validate('query', deleteBuildWorkflowQuerySchema), async (c) => {
    await deleteBuildWorkflow(
      context,
      { policyId: c.req.param('id'), buildWorkflowId: c.req.param('workflowId') },
      c.req.valid('query').updatedAt,
    );
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get(`${buildPath}/results`, async (c) =>
    c.json({
      results: await getBuildResults(context, {
        policyId: c.req.param('id'),
        buildWorkflowId: c.req.param('workflowId'),
      }),
    }),
  );

  routes.get(`${buildPath}/source-documents/:assetId`, async (c) =>
    c.json({
      document: await getSourceDocument(
        context,
        { policyId: c.req.param('id'), buildWorkflowId: c.req.param('workflowId') },
        c.req.param('assetId'),
      ),
    }),
  );

  routes.post(`${buildPath}/cancel`, async (c) => {
    await cancelBuildWorkflow(context, c.req.param('id'), c.req.param('workflowId'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get(`${policyPath}/versions`, async (c) =>
    c.json({ versions: await listPolicyVersions(context, c.req.param('id')) }),
  );

  routes.post(`${policyPath}/versions`, validate('json', createPolicyVersionSchema), async (c) => {
    const version = await createPolicyVersion(
      context,
      c.req.param('id'),
      c.req.valid('json').definitionHash,
    );
    return c.json({ version }, HTTP_CREATED);
  });

  routes.get(`${policyPath}/tags`, async (c) =>
    c.json({ tags: await getPolicyTags(context, c.req.param('id')) }),
  );

  routes.put(`${policyPath}/tags`, validate('json', saveTagsSchema), async (c) => {
    await setPolicyTags(context, c.req.param('id'), c.req.valid('json'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.route('/', createPolicyTestsRoutes(context));
  routes.route('/', createPolicyAnnotationsRoutes(context));

  return routes;
};
