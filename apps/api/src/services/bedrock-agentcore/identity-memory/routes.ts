import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import {
  deleteBatchEvaluation,
  getBatchEvaluation,
  listBatchEvaluations,
  startBatchEvaluation,
  stopBatchEvaluation,
} from './batch-evaluations-service.js';
import {
  createMemory,
  deleteMemory,
  getMemory,
  listMemories,
  MEMORY_STRATEGY_TYPES,
  updateMemory,
} from './memories-service.js';
import {
  createOAuthClient,
  deleteOAuthClient,
  getOAuthClient,
  getTokenVault,
  listOAuthClients,
  OAUTH_VENDORS,
  setTokenVaultKey,
  TOKEN_VAULT_KEY_TYPES,
  updateOAuthClient,
} from './outbound-auth-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_CLIENT_ID_LENGTH = 256;
const MAX_CLIENT_SECRET_LENGTH = 2048;
const MAX_URL_LENGTH = 2048;
const MAX_ARN_LENGTH = 2048;
const MAX_MEMORY_DESCRIPTION_LENGTH = 4096;
const MAX_EVALUATION_DESCRIPTION_LENGTH = 200;
const MIN_EVENT_EXPIRY_DAYS = 7;
const MAX_EVENT_EXPIRY_DAYS = 365;
const MAX_EVALUATORS = 10;
const MAX_LIST_ENTRY_LENGTH = 512;

// The emulator's patterns (docs/screens/agentcore-identity-memory.md "Emulator behaviour")
const OAUTH_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
/** Memories, memory strategies and batch evaluations. */
const UNDERSCORE_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const NAMESPACE_PATTERN = /^[a-zA-Z0-9\-_/]*(\{[a-zA-Z][a-zA-Z0-9]*\}[a-zA-Z0-9\-_/]*)*$/;
const LOG_GROUP_PATTERN = /^[.\-_/#A-Za-z0-9]+$/;
const EVALUATOR_ID_PATTERN =
  /^(Builtin\.[a-zA-Z0-9._-]+|ThirdParty\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+|[a-zA-Z][a-zA-Z0-9-_]{0,99}-[a-zA-Z0-9]{10})$/;
const ROLE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::([0-9]{12})?:role\/.+$/;
const KMS_KEY_ARN_PATTERN = /^arn:aws(-[^:]+)?:kms:[a-z0-9-]+:[0-9]{12}:key\/.+$/;
const URL_PATTERN = /^https?:\/\/\S+$/;

const underscoreName = z
  .string()
  .regex(UNDERSCORE_NAME_PATTERN, 'Start with a letter; use up to 48 letters, numbers and _');

const urlSchema = z.string().max(MAX_URL_LENGTH).regex(URL_PATTERN, 'Enter an http(s) URL');

const clientIdSchema = z.string().min(1).max(MAX_CLIENT_ID_LENGTH);
const providerFields = {
  tenantId: z.string().min(1).max(MAX_CLIENT_ID_LENGTH).optional(),
  discoveryUrl: urlSchema.optional(),
  authorizationServerMetadata: z
    .object({ issuer: urlSchema, authorizationEndpoint: urlSchema, tokenEndpoint: urlSchema })
    .optional(),
};
const clientSecretSchema = z.string().min(1).max(MAX_CLIENT_SECRET_LENGTH);

interface ProviderFields {
  vendor: string;
  tenantId?: string;
  discoveryUrl?: string;
  authorizationServerMetadata?: object;
}

function hasValidDiscovery(input: ProviderFields): boolean {
  const hasUrl = input.discoveryUrl !== undefined;
  const hasMetadata = input.authorizationServerMetadata !== undefined;
  return input.vendor === 'CustomOauth2' ? hasUrl !== hasMetadata : !hasUrl && !hasMetadata;
}

function hasValidTenant(input: ProviderFields): boolean {
  return input.tenantId === undefined || input.vendor === 'MicrosoftOauth2';
}

const DISCOVERY_ISSUE = {
  message: 'A custom provider needs a discovery URL or its metadata; other providers neither',
  path: ['discoveryUrl'],
};
const TENANT_ISSUE = { message: 'Only Microsoft takes a tenant ID', path: ['tenantId'] };

const createOAuthClientSchema = z
  .object({
    name: z.string().regex(OAUTH_NAME_PATTERN, 'Use up to 128 letters, numbers, - and _'),
    vendor: z.enum(OAUTH_VENDORS),
    clientId: clientIdSchema,
    clientSecret: clientSecretSchema,
    ...providerFields,
  })
  .refine(hasValidDiscovery, DISCOVERY_ISSUE)
  .refine(hasValidTenant, TENANT_ISSUE);

const updateOAuthClientSchema = z
  .object({
    vendor: z.string().min(1),
    clientId: clientIdSchema.optional(),
    clientSecret: clientSecretSchema.optional(),
    ...providerFields,
    loaded: z.object({ updatedAt: z.string().nullable() }).optional(),
  })
  .refine(hasValidDiscovery, DISCOVERY_ISSUE)
  .refine(hasValidTenant, TENANT_ISSUE);

const tokenVaultKeySchema = z
  .object({
    keyType: z.enum(TOKEN_VAULT_KEY_TYPES),
    kmsKeyArn: z.string().max(MAX_ARN_LENGTH).regex(KMS_KEY_ARN_PATTERN).optional(),
    loaded: z
      .object({ keyType: z.string().nullable(), kmsKeyArn: z.string().nullable() })
      .optional(),
  })
  .refine((input) => input.keyType !== 'CustomerManagedKey' || input.kmsKeyArn !== undefined, {
    message: 'A customer managed key needs its ARN',
    path: ['kmsKeyArn'],
  });

/** A list by its shape, but a strategy takes one namespace. */
const namespacesSchema = z
  .array(z.string().min(1).max(MAX_LIST_ENTRY_LENGTH).regex(NAMESPACE_PATTERN))
  .max(1);

const strategySchema = z.object({
  type: z.enum(MEMORY_STRATEGY_TYPES),
  name: underscoreName,
  description: z.string().max(MAX_MEMORY_DESCRIPTION_LENGTH).optional(),
  namespaces: namespacesSchema.optional(),
});

const eventExpiryDays = z.number().int().min(MIN_EVENT_EXPIRY_DAYS).max(MAX_EVENT_EXPIRY_DAYS);

const createMemorySchema = z.object({
  name: underscoreName,
  description: z.string().max(MAX_MEMORY_DESCRIPTION_LENGTH).optional(),
  eventExpiryDays,
  executionRoleArn: z.string().max(MAX_ARN_LENGTH).regex(ROLE_ARN_PATTERN).optional(),
  strategies: z.array(strategySchema).default([]),
});

const updateMemorySchema = z.object({
  description: z.string().min(1).max(MAX_MEMORY_DESCRIPTION_LENGTH).optional(),
  eventExpiryDays: eventExpiryDays.optional(),
  addStrategies: z.array(strategySchema).optional(),
  modifyStrategies: z
    .array(
      z.object({
        id: z.string().min(1),
        description: z.string().max(MAX_MEMORY_DESCRIPTION_LENGTH).optional(),
        namespaces: namespacesSchema.optional(),
        /** The strategy that the page was opened with, as the memory's route answers it. */
        loaded: z
          .object({ description: z.string().nullable(), namespaces: z.array(z.string()) })
          .optional(),
      }),
    )
    .optional(),
  deleteStrategyIds: z.array(z.string().min(1)).optional(),
});

const listEntry = z.string().min(1).max(MAX_LIST_ENTRY_LENGTH);
const logGroupName = listEntry.regex(LOG_GROUP_PATTERN, 'Use letters, numbers and . - _ / #');

const startBatchEvaluationSchema = z.object({
  name: underscoreName,
  description: z.string().max(MAX_EVALUATION_DESCRIPTION_LENGTH).optional(),
  evaluatorIds: z.array(z.string().regex(EVALUATOR_ID_PATTERN)).max(MAX_EVALUATORS).optional(),
  serviceNames: z.array(listEntry).min(1),
  logGroupNames: z.array(logGroupName).optional(),
  logGroupNamePrefixes: z.array(logGroupName).optional(),
  sessionIds: z.array(listEntry).optional(),
});

/**
 * Outbound Auth (OAuth2 credential providers and the token vault key), memories and batch
 * evaluations. Names and ids travel as one URL-encoded path segment; Hono decodes them.
 */
export const createIdentityMemoryRoutes: AgentCoreAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/oauth2-credential-providers', async (c) =>
    c.json({ credentialProviders: await listOAuthClients(context) }),
  );
  routes.post(
    '/oauth2-credential-providers',
    validate('json', createOAuthClientSchema),
    async (c) => {
      const credentialProvider = await createOAuthClient(context, c.req.valid('json'));
      return c.json({ credentialProvider }, HTTP_CREATED);
    },
  );
  routes.get('/oauth2-credential-providers/:name', async (c) =>
    c.json({ credentialProvider: await getOAuthClient(context, c.req.param('name')) }),
  );
  routes.put(
    '/oauth2-credential-providers/:name',
    validate('json', updateOAuthClientSchema),
    async (c) =>
      c.json({
        credentialProvider: await updateOAuthClient(
          context,
          c.req.param('name'),
          c.req.valid('json'),
        ),
      }),
  );
  routes.delete('/oauth2-credential-providers/:name', async (c) => {
    await deleteOAuthClient(context, c.req.param('name'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get('/token-vault', async (c) => c.json({ tokenVault: await getTokenVault(context) }));
  routes.put('/token-vault', validate('json', tokenVaultKeySchema), async (c) =>
    c.json({ tokenVault: await setTokenVaultKey(context, c.req.valid('json')) }),
  );

  routes.get('/memories', async (c) => c.json({ memories: await listMemories(context) }));
  routes.post('/memories', validate('json', createMemorySchema), async (c) => {
    const memory = await createMemory(context, c.req.valid('json'));
    return c.json({ memory }, HTTP_CREATED);
  });
  routes.get('/memories/:id', async (c) =>
    c.json({ memory: await getMemory(context, c.req.param('id')) }),
  );
  routes.patch('/memories/:id', validate('json', updateMemorySchema), async (c) =>
    c.json({ memory: await updateMemory(context, c.req.param('id'), c.req.valid('json')) }),
  );
  routes.delete('/memories/:id', async (c) => {
    await deleteMemory(context, c.req.param('id'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get('/batch-evaluations', async (c) =>
    c.json({ batchEvaluations: await listBatchEvaluations(context) }),
  );
  routes.post('/batch-evaluations', validate('json', startBatchEvaluationSchema), async (c) => {
    const batchEvaluation = await startBatchEvaluation(context, c.req.valid('json'));
    return c.json({ batchEvaluation }, HTTP_CREATED);
  });
  routes.get('/batch-evaluations/:id', async (c) =>
    c.json({ batchEvaluation: await getBatchEvaluation(context, c.req.param('id')) }),
  );
  routes.post('/batch-evaluations/:id/stop', async (c) => {
    await stopBatchEvaluation(context, c.req.param('id'));
    return c.body(null, HTTP_NO_CONTENT);
  });
  routes.delete('/batch-evaluations/:id', async (c) => {
    await deleteBatchEvaluation(context, c.req.param('id'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  return routes;
};
