import { AutomatedReasoningCheckResult } from '@aws-sdk/client-bedrock';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { editBody } from '../../shared/edit-body.js';
import type { BedrockContext } from '../bedrock-context.js';
import {
  createPolicyTest,
  deletePolicyTest,
  getPolicyTest,
  listPolicyTests,
  runPolicyTests,
  updatePolicyTest,
} from './policy-tests-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_INPUT_LENGTH = 1024;
const MAX_OUTPUT_LENGTH = 2048;

const testFields = {
  input: z.string().max(MAX_INPUT_LENGTH).optional(),
  output: z.string().min(1).max(MAX_OUTPUT_LENGTH),
  expectedResult: z.enum(AutomatedReasoningCheckResult),
  confidenceThreshold: z.number().min(0).max(1).optional(),
};
const createTestSchema = z.object(testFields);
const updateTestSchema = editBody(
  testFields,
  z.object({
    input: z.string().optional(),
    output: z.string(),
    expectedResult: z.enum(AutomatedReasoningCheckResult).optional(),
    confidenceThreshold: z.number().optional(),
  }),
);
const listTestsQuerySchema = z.object({ buildWorkflowId: z.string().min(1).optional() });
const deleteTestQuerySchema = z.object({ updatedAt: z.iso.datetime() });
const runTestsSchema = z.object({
  buildWorkflowId: z.string().min(1),
  testIds: z.array(z.string().min(1)).min(1).optional(),
});

/** The tests of an Automated Reasoning policy. */
export function createPolicyTestsRoutes(context: BedrockContext) {
  const routes = new Hono();
  const testsPath = '/automated-reasoning-policies/:id/tests';
  const testPath = `${testsPath}/:testId` as const;

  routes.get(testsPath, validate('query', listTestsQuerySchema), async (c) => {
    const { buildWorkflowId = null } = c.req.valid('query');
    return c.json(await listPolicyTests(context, c.req.param('id'), buildWorkflowId));
  });

  routes.post(testsPath, validate('json', createTestSchema), async (c) =>
    c.json(
      { test: await createPolicyTest(context, c.req.param('id'), c.req.valid('json')) },
      HTTP_CREATED,
    ),
  );

  routes.get(testPath, async (c) =>
    c.json({ test: await getPolicyTest(context, c.req.param('id'), c.req.param('testId')) }),
  );

  routes.put(testPath, validate('json', updateTestSchema), async (c) => {
    const { loaded, ...edited } = c.req.valid('json');
    await updatePolicyTest(context, c.req.param('id'), c.req.param('testId'), { edited, loaded });
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.delete(testPath, validate('query', deleteTestQuerySchema), async (c) => {
    const { updatedAt } = c.req.valid('query');
    await deletePolicyTest(context, c.req.param('id'), c.req.param('testId'), updatedAt);
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.post(
    '/automated-reasoning-policies/:id/test-runs',
    validate('json', runTestsSchema),
    async (c) => {
      await runPolicyTests(context, c.req.param('id'), c.req.valid('json'));
      return c.body(null, HTTP_NO_CONTENT);
    },
  );

  return routes;
}
