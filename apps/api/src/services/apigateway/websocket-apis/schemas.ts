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

const MAX_ROUTE_KEY_LENGTH = 128;
const MAX_EXPRESSION_LENGTH = 256;
const MAX_MOCK_RESPONSE_LENGTH = 10_240;
export const PREDEFINED_ROUTE_KEYS = ['$connect', '$disconnect', '$default'] as const;
/** Routes that never answer the client: the connection is made or gone. */
const ONE_WAY_ROUTE_KEYS = new Set(['$connect', '$disconnect']);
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
  z.object({ type: z.literal('lambda'), functionArn: lambdaArn, grantPermission: z.boolean() }),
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

export const createRouteSchema = routeFields
  .extend({ routeKey: routeKeySchema })
  .refine(allowsTwoWay, TWO_WAY_ERROR);

export const updateRouteSchema = routeFields;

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
    ipAddressType,
    routes: z.array(createRouteSchema),
    stage: z.object({ name: stageNameSchema, autoDeploy: z.boolean() }).nullable(),
  })
  .refine(
    (input) => new Set(input.routes.map((route) => route.routeKey)).size === input.routes.length,
    { message: 'Each route key can be used once', path: ['routes'] },
  );

export const updateWebSocketApiSchema = z.object({
  name: apiName,
  description: z.string().max(1024),
  routeSelectionExpression: routeSelectionExpressionSchema,
});

export const createStageSchema = z.object({
  name: stageNameSchema,
  description: z.string().max(1024),
  autoDeploy: z.boolean(),
});

export const deployStageSchema = z.object({
  stageName: stageNameSchema,
  description: z.string().max(1024),
});
