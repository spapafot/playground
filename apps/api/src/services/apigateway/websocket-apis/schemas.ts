import { z } from 'zod';
import {
  apiName,
  description,
  httpUrl,
  ipAddressType,
  lambdaArn,
  MAX_STAGE_NAME_LENGTH,
  routeMethod,
} from '../common-schemas.js';
import { modelName } from '../rest-models/schemas.js';

const MAX_ROUTE_KEY_LENGTH = 128;
const MAX_EXPRESSION_LENGTH = 256;
const MAX_MOCK_RESPONSE_LENGTH = 10_240;
// API Gateway's limit for one mapping template
const MAX_TEMPLATE_LENGTH = 32_768;
const MAX_REQUEST_MODELS = 20;
const MAX_MODEL_KEY_LENGTH = 128;
const MODEL_KEY_PATTERN = /^\S+$/;
/** Where API Gateway reads the API key of a connection to the $connect route. */
export const API_KEY_SELECTION_EXPRESSIONS = [
  '$request.header.x-api-key',
  '$context.authorizer.usageIdentifierKey',
] as const;
export const PREDEFINED_ROUTE_KEYS = ['$connect', '$disconnect', '$default'] as const;
/** Routes that never answer the client: the connection is made or gone. */
export const ONE_WAY_ROUTE_KEYS = new Set(['$connect', '$disconnect']);
// Custom keys are matched against the selection value, so they cannot start with $ or hold spaces
const CUSTOM_ROUTE_KEY_PATTERN = /^[^$\s]\S*$/;
const SELECTION_EXPRESSION_PATTERN = /^\$request\.body\.[A-Za-z0-9_.-]+$/;
const STAGE_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;

export const routeKeySchema = z
  .string()
  .max(MAX_ROUTE_KEY_LENGTH)
  .refine(
    (key) =>
      (PREDEFINED_ROUTE_KEYS as readonly string[]).includes(key) ||
      CUSTOM_ROUTE_KEY_PATTERN.test(key),
    'Use $connect, $disconnect, $default or a key without spaces that does not start with $',
  );

export const integrationSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('lambda'),
    functionArn: lambdaArn,
    grantPermission: z.boolean(),
    templates: z
      .object({
        request: z
          .string()
          .max(MAX_TEMPLATE_LENGTH)
          .refine((template) => template.trim() !== '', 'Enter the request template'),
        response: z.string().max(MAX_TEMPLATE_LENGTH),
      })
      .nullable()
      .default(null),
  }),
  z.object({ type: z.literal('http'), method: routeMethod.exclude(['ANY']), url: httpUrl }),
  z.object({
    type: z.literal('mock'),
    responseBody: z.string().min(1, 'Enter the response').max(MAX_MOCK_RESPONSE_LENGTH),
  }),
]);

const routeFields = z.object({ integration: integrationSchema, twoWay: z.boolean() });

function allowsTwoWay(route: { routeKey: string; twoWay: boolean }): boolean {
  return !route.twoWay || !ONE_WAY_ROUTE_KEYS.has(route.routeKey);
}

const TWO_WAY_ERROR = {
  message: '$connect and $disconnect routes cannot send responses',
  path: ['twoWay'],
};

// The emulator answers a connection to a $connect route with a mock integration with an error
function connectsWithBackend(route: { routeKey: string; integration: { type: string } }): boolean {
  return route.routeKey !== '$connect' || route.integration.type !== 'mock';
}

export const createRouteSchema = routeFields
  .extend({ routeKey: routeKeySchema })
  .refine(allowsTwoWay, TWO_WAY_ERROR)
  .refine(connectsWithBackend, {
    message: 'A $connect route needs a Lambda or HTTP integration',
    path: ['integration'],
  });

const loadedIntegrationSchema = z.object({
  id: z.string(),
  type: z.enum(['lambda', 'http', 'mock', 'other']),
  functionArn: z.string().nullable(),
  method: z.string().nullable(),
  url: z.string().nullable(),
  responseBody: z.string().nullable(),
  templates: z.object({ request: z.string(), response: z.string().nullable() }).nullable(),
});

/** Only what changes, and the integration that the dialog was opened with. */
export const updateRouteSchema = routeFields.partial().extend({
  loaded: loadedIntegrationSchema.nullable().optional(),
});

export const stageNameSchema = z
  .string()
  .min(1)
  .max(MAX_STAGE_NAME_LENGTH)
  .regex(STAGE_NAME_PATTERN, 'Stage names use letters, numbers, - and _');

export const routeSelectionExpressionSchema = z
  .string()
  .max(MAX_EXPRESSION_LENGTH)
  .regex(SELECTION_EXPRESSION_PATTERN, 'Enter an expression such as $request.body.action');

export const createWebSocketApiSchema = z
  .object({
    name: apiName,
    description,
    routeSelectionExpression: routeSelectionExpressionSchema,
    apiKeySelectionExpression: z
      .enum(API_KEY_SELECTION_EXPRESSIONS)
      .default(API_KEY_SELECTION_EXPRESSIONS[0]),
    ipAddressType,
    routes: z.array(createRouteSchema),
    stage: z.object({ name: stageNameSchema, autoDeploy: z.boolean() }).nullable(),
  })
  .refine(
    (input) => new Set(input.routes.map((route) => route.routeKey)).size === input.routes.length,
    { message: 'Each route key can be used once', path: ['routes'] },
  );

/** Only the settings that change. */
export const updateWebSocketApiSchema = z
  .object({
    name: apiName,
    description: z.string().max(1024),
    routeSelectionExpression: routeSelectionExpressionSchema,
    apiKeySelectionExpression: z.enum(API_KEY_SELECTION_EXPRESSIONS),
  })
  .partial();

export const createStageSchema = z.object({
  name: stageNameSchema,
  description: z.string().max(1024),
  autoDeploy: z.boolean(),
});

export const deployStageSchema = z.object({
  stageName: stageNameSchema,
  description: z.string().max(1024),
});

const MAX_AUTHORIZER_NAME_LENGTH = 128;
const MAX_IDENTITY_SOURCES = 10;
const AUTHORIZER_NAME_PATTERN = /^[\w-]+$/;
/** A header or query string parameter of the connection request. */
const IDENTITY_SOURCE_PATTERN = /^route\.request\.(header|querystring)\.[\w-]+$/;

export const webSocketAuthorizerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(MAX_AUTHORIZER_NAME_LENGTH)
    .regex(AUTHORIZER_NAME_PATTERN, 'Names use letters, numbers, - and _'),
  functionArn: lambdaArn,
  grantPermission: z.boolean(),
  identitySources: z
    .array(
      z
        .string()
        .regex(
          IDENTITY_SOURCE_PATTERN,
          'Use route.request.header.<name> or route.request.querystring.<name>',
        ),
    )
    .min(1, 'Add at least one identity source')
    .max(MAX_IDENTITY_SOURCES),
});

/** Only the settings that change, and the identity sources that the dialog was opened with. */
export const updateWebSocketAuthorizerSchema = webSocketAuthorizerSchema.partial().extend({
  loaded: z.object({ identitySources: z.array(z.string()) }).optional(),
});

export const connectAuthorizationSchema = z
  .object({
    authorizationType: z.enum(['NONE', 'AWS_IAM', 'CUSTOM']),
    authorizerId: z.string().min(1).nullable(),
    apiKeyRequired: z.boolean(),
    /** What the dialog was opened with; the three settings belong together. */
    loaded: z
      .object({
        authorizationType: z.string(),
        authorizerId: z.string().nullable(),
        apiKeyRequired: z.boolean(),
      })
      .optional(),
  })
  .refine((input) => input.authorizationType !== 'CUSTOM' || input.authorizerId !== null, {
    message: 'Choose an authorizer',
    path: ['authorizerId'],
  });

export const requestModelsSchema = z
  .object({
    /** Null checks every message against the $default model. */
    modelSelectionExpression: routeSelectionExpressionSchema.nullable(),
    /** An empty list stops checking the route's messages. */
    models: z
      .array(
        z.object({
          key: z
            .string()
            .max(MAX_MODEL_KEY_LENGTH)
            .regex(MODEL_KEY_PATTERN, 'Enter a model key without spaces'),
          modelName,
        }),
      )
      .max(MAX_REQUEST_MODELS),
    /** What the dialog was opened with; the keys are values of the expression. */
    loaded: z
      .object({
        modelSelectionExpression: z.string().nullable(),
        requestModels: z.record(z.string(), z.string()),
      })
      .optional(),
  })
  .refine((input) => new Set(input.models.map((model) => model.key)).size === input.models.length, {
    message: 'Each model key can be used once',
    path: ['models'],
  })
  .refine(
    (input) =>
      input.modelSelectionExpression !== null ||
      input.models.every((model) => model.key === '$default'),
    { message: 'Without a model selection expression, use the key $default', path: ['models'] },
  );
