import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { EventBridgeAreaRoutes } from '../eventbridge-context.js';
import {
  MAX_ARN_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_KEY_IDENTIFIER_LENGTH,
  NAME_CHARACTERS,
} from '../schemas.js';
import {
  API_DESTINATION_HTTP_METHODS,
  createApiDestination,
  deleteApiDestination,
  getApiDestination,
  listApiDestinations,
  updateApiDestination,
} from './api-destination-service.js';
import {
  AUTHORIZATION_TYPES,
  createConnection,
  deauthorizeConnection,
  deleteConnection,
  getConnection,
  listConnections,
  OAUTH_HTTP_METHODS,
  updateConnection,
} from './connection-service.js';

const MAX_NAME_LENGTH = 64;
const MAX_AUTH_VALUE_LENGTH = 512;
const MAX_ENDPOINT_LENGTH = 2048;
const MAX_PARAMETERS = 100;
const MAX_RATE_LIMIT_PER_SECOND = 300;
const HTTPS_URL = /^https:\/\/\S+$/;
// The characters RFC 9110 allows in a header name
const HEADER_NAME = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

const nameSchema = z
  .string()
  .min(1)
  .max(MAX_NAME_LENGTH)
  .regex(NAME_CHARACTERS, 'Names use letters, numbers, ., - and _');
const authValueSchema = z.string().min(1).max(MAX_AUTH_VALUE_LENGTH);
const httpsUrlSchema = z
  .string()
  .max(MAX_ENDPOINT_LENGTH)
  .regex(HTTPS_URL, 'The endpoint must be an https:// URL');

const parameterSchema = z.object({
  key: authValueSchema,
  value: z.string().max(MAX_AUTH_VALUE_LENGTH),
  isSecret: z.boolean(),
});
const parametersSchema = z.object({
  headers: z
    .array(parameterSchema.extend({ key: authValueSchema.regex(HEADER_NAME, 'Not a header name') }))
    .max(MAX_PARAMETERS),
  queryStrings: z.array(parameterSchema).max(MAX_PARAMETERS),
  bodies: z.array(parameterSchema).max(MAX_PARAMETERS),
});

const authorizationSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal(AUTHORIZATION_TYPES[0]),
    apiKeyName: authValueSchema,
    apiKeyValue: authValueSchema,
    invocationParameters: parametersSchema,
  }),
  z.object({
    type: z.literal(AUTHORIZATION_TYPES[1]),
    username: authValueSchema,
    password: authValueSchema,
    invocationParameters: parametersSchema,
  }),
  z.object({
    type: z.literal(AUTHORIZATION_TYPES[2]),
    oauth: z.object({
      authorizationEndpoint: httpsUrlSchema,
      httpMethod: z.enum(OAUTH_HTTP_METHODS),
      clientId: authValueSchema,
      clientSecret: authValueSchema,
      parameters: parametersSchema,
    }),
    invocationParameters: parametersSchema,
  }),
]);

const connectionSettingsSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  kmsKeyIdentifier: z.string().min(1).max(MAX_KEY_IDENTIFIER_LENGTH).optional(),
});

const createConnectionSchema = connectionSettingsSchema.extend({
  name: nameSchema,
  authorization: authorizationSchema,
});

const loadedParametersSchema = z.array(
  // Null for a secret: its value never leaves EventBridge
  z.object({ key: z.string(), value: z.string().nullable(), isSecret: z.boolean() }),
);
const loadedHttpParametersSchema = z.object({
  headers: loadedParametersSchema,
  queryStrings: loadedParametersSchema,
  bodies: loadedParametersSchema,
});

// EventBridge returns no secret, so the authorization is sent only when it changes
const updateConnectionSchema = connectionSettingsSchema.extend({
  authorization: authorizationSchema.optional(),
  // Only compared, so a stored value that the form would refuse doesn't block a save
  loaded: z
    .object({
      description: z.string().optional(),
      kmsKeyIdentifier: z.string().optional(),
      authorization: z.object({
        authorizationType: z.enum(AUTHORIZATION_TYPES).nullable(),
        apiKeyName: z.string().nullable(),
        username: z.string().nullable(),
        oauth: z
          .object({
            authorizationEndpoint: z.string(),
            httpMethod: z.string(),
            clientId: z.string(),
            parameters: loadedHttpParametersSchema,
          })
          .nullable(),
        invocationParameters: loadedHttpParametersSchema,
      }),
    })
    .optional(),
});

const apiDestinationSettingsSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  connectionArn: z.string().min(1).max(MAX_ARN_LENGTH),
  endpoint: httpsUrlSchema,
  httpMethod: z.enum(API_DESTINATION_HTTP_METHODS),
  rateLimitPerSecond: z.number().int().min(1).max(MAX_RATE_LIMIT_PER_SECOND).optional(),
});

const updateApiDestinationSchema = apiDestinationSettingsSchema.extend({
  loaded: z
    .object({
      description: z.string().optional(),
      connectionArn: z.string(),
      endpoint: z.string(),
      httpMethod: z.string(),
      rateLimitPerSecond: z.number().optional(),
    })
    .optional(),
});

const createApiDestinationSchema = apiDestinationSettingsSchema.extend({ name: nameSchema });

export const createIntegrationRoutes: EventBridgeAreaRoutes = (eventbridge) =>
  new Hono()
    .get('/connections', async (context) =>
      context.json({ connections: await listConnections(eventbridge) }),
    )
    .post('/connections', validate('json', createConnectionSchema), async (context) => {
      const arn = await createConnection(eventbridge, context.req.valid('json'));
      return context.json({ arn }, 201);
    })
    .get('/connections/:name', async (context) =>
      context.json({ connection: await getConnection(eventbridge, context.req.param('name')) }),
    )
    .put('/connections/:name', validate('json', updateConnectionSchema), async (context) => {
      const { loaded, ...input } = context.req.valid('json');
      const arn = await updateConnection(eventbridge, context.req.param('name'), input, loaded);
      return context.json({ arn });
    })
    .post('/connections/:name/deauthorize', async (context) => {
      await deauthorizeConnection(eventbridge, context.req.param('name'));
      return context.body(null, 204);
    })
    .delete('/connections/:name', async (context) => {
      await deleteConnection(eventbridge, context.req.param('name'));
      return context.body(null, 204);
    })
    .get('/api-destinations', async (context) =>
      context.json({ apiDestinations: await listApiDestinations(eventbridge) }),
    )
    .post('/api-destinations', validate('json', createApiDestinationSchema), async (context) => {
      const arn = await createApiDestination(eventbridge, context.req.valid('json'));
      return context.json({ arn }, 201);
    })
    .get('/api-destinations/:name', async (context) =>
      context.json({
        apiDestination: await getApiDestination(eventbridge, context.req.param('name')),
      }),
    )
    .put(
      '/api-destinations/:name',
      validate('json', updateApiDestinationSchema),
      async (context) => {
        const { loaded, ...input } = context.req.valid('json');
        const name = context.req.param('name');
        const arn = await updateApiDestination(eventbridge, name, input, loaded);
        return context.json({ arn });
      },
    )
    .delete('/api-destinations/:name', async (context) => {
      await deleteApiDestination(eventbridge, context.req.param('name'));
      return context.body(null, 204);
    });
