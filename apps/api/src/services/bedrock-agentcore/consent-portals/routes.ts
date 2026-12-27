import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import {
  createConsentPortal,
  deleteConsentPortal,
  getConsentPortal,
  listConsentPortals,
  updateConsentPortal,
} from './consent-portals-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_DESCRIPTION_LENGTH = 512;

// The service's patterns (docs/screens/agentcore-identity-memory.md "Emulator behaviour")
const NAME_PATTERN = /^[a-zA-Z0-9_-]{1,50}$/;
const SCOPE_PATTERN = /^[\x21\x23-\x5B\x5D-\x7E]{1,255}$/;
const ROLE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::[0-9]{12}:role\/.+$/;
const PROVIDER_ARN_PATTERN =
  /^arn:[^:]+:bedrock-agentcore:[^:]+:[0-9]{12}:token-vault\/[\w-]{1,64}\/oauth2credentialprovider\/[\w-]{1,128}$/;

const descriptionSchema = z.string().max(MAX_DESCRIPTION_LENGTH);
const roleArnSchema = z.string().regex(ROLE_ARN_PATTERN, 'Expected an IAM role ARN');
const identityProviderSchema = z.object({
  credentialProviderArn: z
    .string()
    .regex(PROVIDER_ARN_PATTERN, 'Expected the ARN of an OAuth client'),
  scopes: z
    .array(z.string().regex(SCOPE_PATTERN, 'Use no spaces, quotation marks or backslashes'))
    .min(1),
  audience: z.string().min(1).nullable(),
});

const createSchema = z.object({
  name: z.string().regex(NAME_PATTERN, 'Use up to 50 letters, numbers, hyphens and underscores'),
  description: descriptionSchema.optional(),
  gatewayId: z.string().min(1),
  identityProvider: identityProviderSchema,
  roleArn: roleArnSchema,
});

const updateSchema = z.object({
  description: descriptionSchema.optional(),
  identityProvider: identityProviderSchema.optional(),
  roleArn: roleArnSchema.optional(),
  /** What the page was opened with, as the portal's route answers it. */
  loaded: z
    .object({
      description: z.string().nullable(),
      identityProvider: z.object({
        credentialProviderArn: z.string(),
        scopes: z.array(z.string()),
        audience: z.string().nullable(),
      }),
      roleArn: z.string().nullable(),
    })
    .partial()
    .optional(),
});

/** The consent portals of the Outbound Auth page. */
export const createConsentPortalsRoutes: AgentCoreAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/consent-portals', async (c) =>
    c.json({ consentPortals: await listConsentPortals(context) }),
  );
  routes.post('/consent-portals', validate('json', createSchema), async (c) =>
    c.json(
      { consentPortal: await createConsentPortal(context, c.req.valid('json')) },
      HTTP_CREATED,
    ),
  );
  routes.get('/consent-portals/:id', async (c) =>
    c.json({ consentPortal: await getConsentPortal(context, c.req.param('id')) }),
  );
  routes.patch('/consent-portals/:id', validate('json', updateSchema), async (c) => {
    const { id } = c.req.param();
    return c.json({ consentPortal: await updateConsentPortal(context, id, c.req.valid('json')) });
  });
  routes.delete('/consent-portals/:id', async (c) => {
    await deleteConsentPortal(context, c.req.param('id'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  return routes;
};
