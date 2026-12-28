import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import { authorizerSchema, newAuthorizerSchema } from '../shared/jwt-authorizer.js';
import { networkSchema } from '../shared/network.js';
import { tagsSchema } from '../shared/tags-service.js';
import { endAgentSession, invokeAgent } from './agent-invocations-service.js';
import {
  createAgentRuntime,
  createAgentRuntimeEndpoint,
  deleteAgentRuntime,
  deleteAgentRuntimeEndpoint,
  getAgentRuntime,
  getAgentRuntimeEndpoint,
  isIdleWithinLifetime,
  listAgentRuntimeEndpoints,
  listAgentRuntimes,
  listAgentRuntimeVersions,
  PLATFORM_VERSIONS,
  SERVER_PROTOCOLS,
  SESSION_TIMES_MESSAGE,
  updateAgentRuntime,
  updateAgentRuntimeEndpoint,
} from './agent-runtimes-service.js';
import { fileSystemsSchema } from './file-systems.js';
import { allowedPortsSchema, serverPathSchema, serverPortSchema } from './server-ports.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_RUNTIME_DESCRIPTION_LENGTH = 4096;
const MAX_ENDPOINT_DESCRIPTION_LENGTH = 256;
const MAX_ENVIRONMENT_VARIABLES = 50;
const MAX_VARIABLE_NAME_LENGTH = 100;
const MAX_VARIABLE_VALUE_LENGTH = 5000;
const MAX_OBJECT_KEY_LENGTH = 1024;
const MAX_OBJECT_VERSION_LENGTH = 1024;
const MAX_ENTRY_POINT_PARTS = 2;
const MAX_ENTRY_POINT_LENGTH = 128;
const MIN_LIFECYCLE_SECONDS = 60;
const MAX_LIFECYCLE_SECONDS = 1_209_600;
const SESSION_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_-]{32,255}$/;

// AgentCore's rules: names for runtimes and endpoints, the ECR image URI and the role ARN
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const CONTAINER_URI_PATTERN =
  /^(([0-9]{12})\.dkr\.ecr\.([a-z0-9-]+)\.amazonaws\.com(\.cn)?|public\.ecr\.aws)\/((?:[a-z0-9]+(?:[._-][a-z0-9]+)*\/)*[a-z0-9]+(?:[._-][a-z0-9]+)*)(?::([^:@]{1,300}))?(?:@(.+))?$/;
const ROLE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::([0-9]{12})?:role\/.+$/;
// A bucket name as S3 allows it, and the name of a runtime such as PYTHON_3_13
const BUCKET_PATTERN = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
const CODE_RUNTIME_PATTERN = /^[A-Z][A-Z0-9_]*$/;
const CAPACITY_PROVIDER_ARN_PATTERN =
  /^arn:aws(-[^:]+)?:bedrock-agentcore:[a-z0-9-]+:[0-9]{12}:capacity-provider\/[a-zA-Z][a-zA-Z0-9_]{0,47}-[a-zA-Z0-9]{10}$/;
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

const sourceSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('CONTAINER'),
    containerUri: z.string().regex(CONTAINER_URI_PATTERN, 'Expected an Amazon ECR image URI'),
  }),
  z.object({
    type: z.literal('CODE'),
    bucket: z.string().regex(BUCKET_PATTERN, 'Expected a bucket name'),
    key: z.string().min(1).max(MAX_OBJECT_KEY_LENGTH),
    versionId: z.string().min(1).max(MAX_OBJECT_VERSION_LENGTH).optional(),
    runtime: z.string().regex(CODE_RUNTIME_PATTERN, 'Expected a runtime such as PYTHON_3_13'),
    entryPoint: z
      .array(z.string().min(1).max(MAX_ENTRY_POINT_LENGTH))
      .min(1)
      .max(MAX_ENTRY_POINT_PARTS),
  }),
]);

const capacityProviderArnSchema = z
  .string()
  .regex(CAPACITY_PROVIDER_ARN_PATTERN, 'Expected a capacity provider ARN');

const lifecycleSecondsSchema = z
  .number()
  .int()
  .min(MIN_LIFECYCLE_SECONDS)
  .max(MAX_LIFECYCLE_SECONDS)
  .optional();

const configurationSchema = z.object({
  description: z.string().max(MAX_RUNTIME_DESCRIPTION_LENGTH).optional(),
  source: sourceSchema,
  roleArn: z.string().regex(ROLE_ARN_PATTERN, 'Expected an IAM role ARN'),
  network: networkSchema.default({ mode: 'PUBLIC' }),
  platformVersion: z.enum(PLATFORM_VERSIONS).optional(),
  serverProtocol: z.enum(SERVER_PROTOCOLS).default('HTTP'),
  serverPort: serverPortSchema.nullish(),
  serverPath: serverPathSchema.nullish(),
  allowedPorts: allowedPortsSchema.optional(),
  fileSystems: fileSystemsSchema.optional(),
  authorizer: newAuthorizerSchema.default({ type: 'AWS_IAM' }),
  environmentVariables: environmentVariablesSchema.default({}),
  idleSessionTimeoutSeconds: lifecycleSecondsSchema,
  maxLifetimeSeconds: lifecycleSecondsSchema,
});

const createRuntimeSchema = configurationSchema
  .extend({
    name: nameSchema,
    capacityProviderArn: capacityProviderArnSchema.optional(),
    tags: tagsSchema.optional(),
  })
  .refine(isIdleWithinLifetime, {
    message: SESSION_TIMES_MESSAGE,
    path: ['idleSessionTimeoutSeconds'],
  });

const loadedSettingSchema = z.record(z.string(), z.unknown());

/** Only what the user changed. The other settings of the current version are kept. */
const updateRuntimeSchema = z.object({
  description: configurationSchema.shape.description,
  source: sourceSchema.optional(),
  roleArn: configurationSchema.shape.roleArn.optional(),
  network: networkSchema.optional(),
  platformVersion: configurationSchema.shape.platformVersion,
  serverProtocol: z.enum(SERVER_PROTOCOLS).optional(),
  serverPort: configurationSchema.shape.serverPort,
  serverPath: configurationSchema.shape.serverPath,
  allowedPorts: configurationSchema.shape.allowedPorts,
  fileSystems: configurationSchema.shape.fileSystems,
  authorizer: authorizerSchema.optional(),
  idleSessionTimeoutSeconds: lifecycleSecondsSchema,
  maxLifetimeSeconds: lifecycleSecondsSchema,
  environmentVariables: z
    .object({
      set: environmentVariablesSchema.default({}),
      remove: z.array(z.string()).default([]),
    })
    .optional(),
  capacityProviderArn: capacityProviderArnSchema.nullish(),
  /** The settings that the page was opened with, as the agent's route answers them. */
  loaded: z
    .object({
      source: loadedSettingSchema.optional(),
      network: loadedSettingSchema.optional(),
      jwt: loadedSettingSchema.nullish(),
      sessionTimes: loadedSettingSchema.optional(),
      allowedPorts: z.array(z.unknown()).optional(),
      fileSystems: z.array(z.unknown()).optional(),
      capacityProviderArn: z.string().nullish(),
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

const sessionIdSchema = z
  .string()
  .regex(SESSION_ID_PATTERN, 'Use 33 to 256 letters, numbers, hyphens and underscores');

const invocationSchema = z.object({
  endpoint: nameSchema,
  sessionId: sessionIdSchema,
  payload: z.string().min(1),
});

const sessionParamsSchema = z.object({ id: z.string(), sessionId: sessionIdSchema });
const sessionQuerySchema = z.object({ endpoint: nameSchema });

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

  routes.post('/agent-runtimes/:id/invocations', validate('json', invocationSchema), async (c) => {
    const { signal } = c.req.raw;
    try {
      const answer = await invokeAgent(context, c.req.param('id'), c.req.valid('json'), signal);
      return c.json({ answer });
    } catch (error) {
      // The user canceled the request, so nobody reads this answer
      if (signal.aborted) return c.body(null, HTTP_NO_CONTENT);
      throw error;
    }
  });
  routes.delete(
    '/agent-runtimes/:id/sessions/:sessionId',
    validate('param', sessionParamsSchema),
    validate('query', sessionQuerySchema),
    async (c) => {
      const { id, sessionId } = c.req.valid('param');
      await endAgentSession(context, id, sessionId, c.req.valid('query').endpoint);
      return c.body(null, HTTP_NO_CONTENT);
    },
  );

  return routes;
};
