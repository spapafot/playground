import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import { tagsSchema } from '../shared/tags-service.js';
import {
  createApiKey,
  deleteApiKey,
  getApiKey,
  listApiKeys,
  updateApiKey,
} from './api-keys-service.js';
import {
  createWorkloadIdentity,
  deleteWorkloadIdentity,
  getWorkloadIdentity,
  listWorkloadIdentities,
  updateWorkloadIdentity,
} from './workload-identities-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_API_KEY_LENGTH = 65_536;
const MAX_URL_LENGTH = 2048;

// The emulator's patterns (docs/screens/agentcore-identity-memory.md "Emulator behaviour")
const API_KEY_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const WORKLOAD_IDENTITY_NAME_PATTERN = /^[A-Za-z0-9_.-]{3,255}$/;
const RETURN_URL_PATTERN = /^\w+:\/?\/?\S+$/;

const apiKeySchema = z.string().min(1).max(MAX_API_KEY_LENGTH);
const returnUrlsSchema = z.array(
  z.string().max(MAX_URL_LENGTH).regex(RETURN_URL_PATTERN, 'Expected a URL'),
);

const createApiKeySchema = z.object({
  name: z.string().regex(API_KEY_NAME_PATTERN, 'Use up to 128 letters, numbers, - and _'),
  apiKey: apiKeySchema,
});

const updateApiKeySchema = z.object({
  apiKey: apiKeySchema,
  loaded: z
    .object({
      secretArn: z.string().nullable(),
      secretJsonKey: z.string().nullable(),
      secretVersionId: z.string().nullable(),
    })
    .optional(),
});

const createWorkloadIdentitySchema = z.object({
  name: z
    .string()
    .regex(WORKLOAD_IDENTITY_NAME_PATTERN, 'Use 3 to 255 letters, numbers, ".", "_" and "-"'),
  allowedReturnUrls: returnUrlsSchema.default([]),
  tags: tagsSchema.optional(),
});

const updateWorkloadIdentitySchema = z.object({
  allowedReturnUrls: returnUrlsSchema,
  loaded: z.array(z.string()).optional(),
});

/** API keys (a kind of Outbound Auth) and workload identities. */
export const createIdentityRoutes: AgentCoreAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/api-key-credential-providers', async (c) =>
    c.json({ credentialProviders: await listApiKeys(context) }),
  );
  routes.post('/api-key-credential-providers', validate('json', createApiKeySchema), async (c) => {
    const credentialProvider = await createApiKey(context, c.req.valid('json'));
    return c.json({ credentialProvider }, HTTP_CREATED);
  });
  routes.get('/api-key-credential-providers/:name', async (c) =>
    c.json({ credentialProvider: await getApiKey(context, c.req.param('name')) }),
  );
  routes.put(
    '/api-key-credential-providers/:name',
    validate('json', updateApiKeySchema),
    async (c) => {
      const { name } = c.req.param();
      return c.json({
        credentialProvider: await updateApiKey(context, name, c.req.valid('json')),
      });
    },
  );
  routes.delete('/api-key-credential-providers/:name', async (c) => {
    await deleteApiKey(context, c.req.param('name'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get('/workload-identities', async (c) =>
    c.json({ workloadIdentities: await listWorkloadIdentities(context) }),
  );
  routes.post('/workload-identities', validate('json', createWorkloadIdentitySchema), async (c) => {
    const workloadIdentity = await createWorkloadIdentity(context, c.req.valid('json'));
    return c.json({ workloadIdentity }, HTTP_CREATED);
  });
  routes.get('/workload-identities/:name', async (c) =>
    c.json({ workloadIdentity: await getWorkloadIdentity(context, c.req.param('name')) }),
  );
  routes.patch(
    '/workload-identities/:name',
    validate('json', updateWorkloadIdentitySchema),
    async (c) => {
      const { name } = c.req.param();
      return c.json({
        workloadIdentity: await updateWorkloadIdentity(context, name, c.req.valid('json')),
      });
    },
  );
  routes.delete('/workload-identities/:name', async (c) => {
    await deleteWorkloadIdentity(context, c.req.param('name'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  return routes;
};
