import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { CognitoContext } from '../cognito-context.js';
import { poolParamSchema } from '../cognito-params.js';
import {
  addClientSecret,
  createAppClient,
  deleteAppClient,
  deleteClientSecret,
  getAppClient,
  listAppClients,
  listClientSecrets,
  listIdentityProviderOptions,
  updateAppClient,
} from './app-clients-service.js';

const MAX_CLIENT_ID_LENGTH = 128;
const MAX_CLIENT_NAME_LENGTH = 128;
const MAX_URL_LENGTH = 1024;
const MAX_URLS = 100;
const MAX_PROVIDER_NAME_LENGTH = 32;
const MAX_SCOPE_LENGTH = 256;
const MAX_SCOPES = 50;
const MIN_AUTH_SESSION_MINUTES = 3;
const MAX_AUTH_SESSION_MINUTES = 15;
const MAX_SECRET_ID_LENGTH = 256;

export const EXPLICIT_AUTH_FLOWS = [
  'ALLOW_USER_AUTH',
  'ALLOW_ADMIN_USER_PASSWORD_AUTH',
  'ALLOW_CUSTOM_AUTH',
  'ALLOW_USER_PASSWORD_AUTH',
  'ALLOW_USER_SRP_AUTH',
  'ALLOW_REFRESH_TOKEN_AUTH',
] as const;

const clientIdSchema = z
  .string()
  .max(MAX_CLIENT_ID_LENGTH)
  .regex(/^[\w+]+$/, 'Expected an app client ID');

const clientParamSchema = poolParamSchema.extend({ clientId: clientIdSchema });
const secretParamSchema = clientParamSchema.extend({
  secretId: z.string().min(1).max(MAX_SECRET_ID_LENGTH),
});

const clientNameSchema = z
  .string()
  .min(1)
  .max(MAX_CLIENT_NAME_LENGTH)
  .regex(/^[\w\s+=,.@-]+$/, 'Use letters, numbers, spaces and + = , . @ -');

const tokenValiditySchema = z.object({
  value: z.number().int().positive(),
  unit: z.enum(['seconds', 'minutes', 'hours', 'days']),
});

const urlListSchema = z.array(z.string().min(1).max(MAX_URL_LENGTH)).max(MAX_URLS);

const clientSettingsSchema = z.object({
  clientName: clientNameSchema.optional(),
  explicitAuthFlows: z.array(z.enum(EXPLICIT_AUTH_FLOWS)).optional(),
  tokenValidity: z
    .object({
      refreshToken: tokenValiditySchema,
      accessToken: tokenValiditySchema,
      idToken: tokenValiditySchema,
    })
    .optional(),
  authSessionValidityMinutes: z
    .number()
    .int()
    .min(MIN_AUTH_SESSION_MINUTES)
    .max(MAX_AUTH_SESSION_MINUTES)
    .optional(),
  enableTokenRevocation: z.boolean().optional(),
  preventUserExistenceErrors: z.boolean().optional(),
  callbackUrls: urlListSchema.optional(),
  logoutUrls: urlListSchema.optional(),
  supportedIdentityProviders: z.array(z.string().min(1).max(MAX_PROVIDER_NAME_LENGTH)).optional(),
  allowedOAuthFlows: z.array(z.enum(['code', 'implicit', 'client_credentials'])).optional(),
  allowedOAuthScopes: z.array(z.string().min(1).max(MAX_SCOPE_LENGTH)).max(MAX_SCOPES).optional(),
});

const createClientSchema = clientSettingsSchema.extend({
  clientName: clientNameSchema,
  generateSecret: z.boolean(),
});

/** App clients, their secrets and the identity providers they can offer. */
export function createAppClientRoutes(context: CognitoContext): Hono {
  const clientsPath = '/user-pools/:poolId/app-clients';
  const clientPath = `${clientsPath}/:clientId`;
  return new Hono()
    .get(clientsPath, validate('param', poolParamSchema), async (c) =>
      c.json({ appClients: await listAppClients(context.cognito(), c.req.valid('param').poolId) }),
    )
    .post(
      clientsPath,
      validate('param', poolParamSchema),
      validate('json', createClientSchema),
      async (c) => {
        const { poolId } = c.req.valid('param');
        const appClient = await createAppClient(context.cognito(), poolId, c.req.valid('json'));
        return c.json({ appClient }, 201);
      },
    )
    .get(clientPath, validate('param', clientParamSchema), async (c) => {
      const { poolId, clientId } = c.req.valid('param');
      return c.json({ appClient: await getAppClient(context.cognito(), poolId, clientId) });
    })
    .patch(
      clientPath,
      validate('param', clientParamSchema),
      validate('json', clientSettingsSchema),
      async (c) => {
        const { poolId, clientId } = c.req.valid('param');
        const appClient = await updateAppClient(
          context.cognito(),
          poolId,
          clientId,
          c.req.valid('json'),
        );
        return c.json({ appClient });
      },
    )
    .delete(clientPath, validate('param', clientParamSchema), async (c) => {
      const { poolId, clientId } = c.req.valid('param');
      await deleteAppClient(context.cognito(), poolId, clientId);
      return c.body(null, 204);
    })
    .get(`${clientPath}/secrets`, validate('param', clientParamSchema), async (c) => {
      const { poolId, clientId } = c.req.valid('param');
      return c.json({
        clientSecrets: await listClientSecrets(context.cognito(), poolId, clientId),
      });
    })
    .post(`${clientPath}/secrets`, validate('param', clientParamSchema), async (c) => {
      const { poolId, clientId } = c.req.valid('param');
      return c.json(
        { clientSecret: await addClientSecret(context.cognito(), poolId, clientId) },
        201,
      );
    })
    .delete(`${clientPath}/secrets/:secretId`, validate('param', secretParamSchema), async (c) => {
      const { poolId, clientId, secretId } = c.req.valid('param');
      await deleteClientSecret(context.cognito(), poolId, clientId, secretId);
      return c.body(null, 204);
    })
    .get(
      '/user-pools/:poolId/identity-provider-options',
      validate('param', poolParamSchema),
      async (c) => {
        const { poolId } = c.req.valid('param');
        return c.json({
          identityProviders: await listIdentityProviderOptions(context.cognito(), poolId),
        });
      },
    );
}
