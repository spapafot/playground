import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import {
  createAgentRuntime,
  createAgentRuntimeEndpoint,
  deleteAgentRuntime,
  deleteAgentRuntimeEndpoint,
  getAgentRuntime,
  getAgentRuntimeEndpoint,
  listAgentRuntimeEndpoints,
  listAgentRuntimes,
  listAgentRuntimeVersions,
  NETWORK_MODES,
  SERVER_PROTOCOLS,
  updateAgentRuntime,
  updateAgentRuntimeEndpoint,
} from './agent-runtimes-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_RUNTIME_DESCRIPTION_LENGTH = 1200;
const MAX_ENDPOINT_DESCRIPTION_LENGTH = 256;
const MAX_ENVIRONMENT_VARIABLES = 50;
const MAX_VARIABLE_NAME_LENGTH = 100;
const MAX_VARIABLE_VALUE_LENGTH = 5000;

// AgentCore's rules: names for runtimes and endpoints, the ECR image URI and the role ARN
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const CONTAINER_URI_PATTERN =
  /^(([0-9]{12})\.dkr\.ecr\.([a-z0-9-]+)\.amazonaws\.com(\.cn)?|public\.ecr\.aws)\/((?:[a-z0-9]+(?:[._-][a-z0-9]+)*\/)*[a-z0-9]+(?:[._-][a-z0-9]+)*)(?::([^:@]{1,300}))?(?:@(.+))?$/;
const ROLE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::([0-9]{12})?:role\/.+$/;
const VERSION_PATTERN = /^[1-9][0-9]{0,8}$/;

const nameSchema = z
  .string()
  .regex(NAME_PATTERN, 'Start with a letter; use letters, numbers and underscores, up to 48');

const versionSchema = z.string().regex(VERSION_PATTERN, 'Expected a version number');

const environmentVariablesSchema = z
  .record(
    z.string().min(1).max(MAX_VARIABLE_NAME_LENGTH),
    z.string().max(MAX_VARIABLE_VALUE_LENGTH),
  )
  .refine((variables) => Object.keys(variables).length <= MAX_ENVIRONMENT_VARIABLES, {
    message: `At most ${MAX_ENVIRONMENT_VARIABLES} environment variables`,
  });

const configurationSchema = z.object({
  description: z.string().max(MAX_RUNTIME_DESCRIPTION_LENGTH).optional(),
  containerUri: z.string().regex(CONTAINER_URI_PATTERN, 'Expected an Amazon ECR image URI'),
  roleArn: z.string().regex(ROLE_ARN_PATTERN, 'Expected an IAM role ARN'),
  networkMode: z.enum(NETWORK_MODES).default('PUBLIC'),
  serverProtocol: z.enum(SERVER_PROTOCOLS).default('HTTP'),
  environmentVariables: environmentVariablesSchema.default({}),
});

const createRuntimeSchema = configurationSchema.extend({ name: nameSchema });

/** Only what the user changed. The other settings of the current version are kept. */
const updateRuntimeSchema = z.object({
  description: configurationSchema.shape.description,
  containerUri: configurationSchema.shape.containerUri.optional(),
  roleArn: configurationSchema.shape.roleArn.optional(),
  networkMode: z.enum(NETWORK_MODES).optional(),
  serverProtocol: z.enum(SERVER_PROTOCOLS).optional(),
  environmentVariables: z
    .object({
      set: environmentVariablesSchema.default({}),
      remove: z.array(z.string()).default([]),
    })
    .optional(),
});

const versionQuerySchema = z.object({ version: versionSchema.optional() });

const endpointDescriptionSchema = z.string().max(MAX_ENDPOINT_DESCRIPTION_LENGTH).optional();

const createEndpointSchema = z.object({
  name: nameSchema,
  version: versionSchema.optional(),
  description: endpointDescriptionSchema,
});

const updateEndpointSchema = z.object({
  version: versionSchema.optional(),
  description: z.string().min(1).max(MAX_ENDPOINT_DESCRIPTION_LENGTH).optional(),
});

/**
 * Agents: agent runtimes, their versions and their endpoints. Runtime ids
 * and endpoint names hold only letters, digits, "_" and "-", so they travel as plain segments.
 */
export const createRuntimeRoutes: AgentCoreAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/agent-runtimes', async (c) =>
    c.json({ agentRuntimes: await listAgentRuntimes(context) }),
  );
  routes.post('/agent-runtimes', validate('json', createRuntimeSchema), async (c) => {
    const agentRuntime = await createAgentRuntime(context, c.req.valid('json'));
    return c.json({ agentRuntime }, HTTP_CREATED);
  });
  routes.get('/agent-runtimes/:id', validate('query', versionQuerySchema), async (c) => {
    const { version } = c.req.valid('query');
    return c.json({ agentRuntime: await getAgentRuntime(context, c.req.param('id'), version) });
  });
  routes.patch('/agent-runtimes/:id', validate('json', updateRuntimeSchema), async (c) =>
    c.json({
      agentRuntime: await updateAgentRuntime(context, c.req.param('id'), c.req.valid('json')),
    }),
  );
  routes.delete('/agent-runtimes/:id', async (c) => {
    await deleteAgentRuntime(context, c.req.param('id'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get('/agent-runtimes/:id/versions', async (c) =>
    c.json({ versions: await listAgentRuntimeVersions(context, c.req.param('id')) }),
  );

  routes.get('/agent-runtimes/:id/endpoints', async (c) =>
    c.json({ endpoints: await listAgentRuntimeEndpoints(context, c.req.param('id')) }),
  );
  routes.post(
    '/agent-runtimes/:id/endpoints',
    validate('json', createEndpointSchema),
    async (c) => {
      const endpoint = await createAgentRuntimeEndpoint(
        context,
        c.req.param('id'),
        c.req.valid('json'),
      );
      return c.json({ endpoint }, HTTP_CREATED);
    },
  );
  routes.get('/agent-runtimes/:id/endpoints/:name', async (c) =>
    c.json({
      endpoint: await getAgentRuntimeEndpoint(context, c.req.param('id'), c.req.param('name')),
    }),
  );
  routes.patch(
    '/agent-runtimes/:id/endpoints/:name',
    validate('json', updateEndpointSchema),
    async (c) =>
      c.json({
        endpoint: await updateAgentRuntimeEndpoint(
          context,
          c.req.param('id'),
          c.req.param('name'),
          c.req.valid('json'),
        ),
      }),
  );
  routes.delete('/agent-runtimes/:id/endpoints/:name', async (c) => {
    await deleteAgentRuntimeEndpoint(context, c.req.param('id'), c.req.param('name'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  return routes;
};
