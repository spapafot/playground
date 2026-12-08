import { SecurityPolicy } from '@aws-sdk/client-api-gateway';
import { z } from 'zod';
import { isLambdaFunctionArn } from '../shared/lambda-permission.js';

const MAX_API_NAME_LENGTH = 128;
const MAX_DESCRIPTION_LENGTH = 1024;
const MAX_STAGE_NAME_LENGTH = 128;
const MAX_PATH_PART_LENGTH = 512;
const MAX_WIZARD_ITEMS = 50;
const MAX_CORS_VALUES = 100;
const MAX_CORS_VALUE_LENGTH = 1024;
/** API Gateway's upper bound for Access-Control-Max-Age (one day). */
const MAX_CORS_MAX_AGE_SECONDS = 86400;
/** Far above real OpenAPI definitions; keeps one pasted file from filling the API's memory. */
const MAX_DEFINITION_LENGTH = 5 * 1024 * 1024;
const MAX_ROUTE_KEY_LENGTH = 1024;
/** API Gateway's tag limits: 50 tags per resource, keys up to 128 and values up to 256. */
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;

export const ROUTE_METHODS = [
  'ANY',
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'HEAD',
  'OPTIONS',
  'DELETE',
] as const;
export const REST_METHODS = [
  'ANY',
  'DELETE',
  'GET',
  'HEAD',
  'OPTIONS',
  'PATCH',
  'POST',
  'PUT',
] as const;

/** "/", or segments without blanks or empty parts, or the catch-all "$default" route. */
const ROUTE_PATH_PATTERN = /^(\$default|\/|(\/[^\s/]+)+)$/;
const HTTP_STAGE_NAME_PATTERN = /^(\$default|[A-Za-z0-9_-]+)$/;
const REST_STAGE_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
/** A literal path part, a {parameter} or a greedy {proxy+} parameter. */
const PATH_PART_PATTERN = /^(\{[A-Za-z0-9._-]+\+?\}|[A-Za-z0-9._~:@!$&'()*,;=-]+)$/;
const HTTP_URL_PATTERN = /^https?:\/\/[^\s/]+/;

const apiName = z.string().trim().min(1).max(MAX_API_NAME_LENGTH);
const description = z.string().max(MAX_DESCRIPTION_LENGTH).optional();
const ipAddressType = z.enum(['ipv4', 'dualstack']);
const routeMethod = z.enum(ROUTE_METHODS);
const routePath = z
  .string()
  .regex(ROUTE_PATH_PATTERN, 'Enter a path that starts with "/", or $default');
const httpUrl = z.string().regex(HTTP_URL_PATTERN, 'Enter an http:// or https:// URL');
const lambdaArn = z
  .string()
  .refine(isLambdaFunctionArn, 'Enter a Lambda function ARN (arn:aws:lambda:...:function:...)');
const httpStageName = z
  .string()
  .max(MAX_STAGE_NAME_LENGTH)
  .regex(HTTP_STAGE_NAME_PATTERN, 'Stage names use letters, numbers, - and _, or $default');
const restStageName = z
  .string()
  .max(MAX_STAGE_NAME_LENGTH)
  .regex(REST_STAGE_NAME_PATTERN, 'Stage names use letters, numbers, - and _');

const integrationInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('lambda'), functionArn: lambdaArn, grantPermission: z.boolean() }),
  z.object({ type: z.literal('http'), method: routeMethod, url: httpUrl }),
]);

const wizardIntegration = z.intersection(integrationInput, z.object({ key: z.string().min(1) }));

const wizardRoute = z.object({
  method: routeMethod,
  path: routePath,
  integrationKey: z.string().min(1).nullable(),
});

const wizardStage = z.object({ name: httpStageName, autoDeploy: z.boolean() });

function findDuplicate(values: string[]): string | undefined {
  return values.find((value, index) => values.indexOf(value) !== index);
}

export const createHttpApiSchema = z
  .object({
    name: apiName,
    ipAddressType,
    integrations: z.array(wizardIntegration).max(MAX_WIZARD_ITEMS),
    routes: z.array(wizardRoute).max(MAX_WIZARD_ITEMS),
    stages: z.array(wizardStage).max(MAX_WIZARD_ITEMS),
  })
  .superRefine((input, context) => {
    const integrationKeys = new Set(input.integrations.map((integration) => integration.key));
    input.routes.forEach((route, index) => {
      if (route.integrationKey !== null && !integrationKeys.has(route.integrationKey)) {
        context.addIssue({
          code: 'custom',
          path: ['routes', index, 'integrationKey'],
          message: 'Choose one of the integrations of this API',
        });
      }
    });
    const routeKeys = input.routes.map((route) =>
      route.path === '$default' ? route.path : `${route.method} ${route.path}`,
    );
    const duplicateRoute = findDuplicate(routeKeys);
    if (duplicateRoute) {
      context.addIssue({
        code: 'custom',
        path: ['routes'],
        message: `The route ${duplicateRoute} is defined twice`,
      });
    }
    const duplicateStage = findDuplicate(input.stages.map((stage) => stage.name));
    if (duplicateStage) {
      context.addIssue({
        code: 'custom',
        path: ['stages'],
        message: `The stage ${duplicateStage} is defined twice`,
      });
    }
  });

export const createRouteSchema = z.object({
  method: routeMethod,
  path: routePath,
  integrationId: z.string().min(1).optional(),
});

export const updateRouteSchema = z
  .object({
    method: routeMethod.optional(),
    path: routePath.optional(),
    integrationId: z.string().min(1).nullable().optional(),
  })
  .refine(
    (input) => (input.method === undefined) === (input.path === undefined),
    'Send the method and the path together',
  );

export const createIntegrationSchema = integrationInput;

export const createHttpStageSchema = z.object({
  name: httpStageName,
  autoDeploy: z.boolean(),
  description,
});

export const updateHttpStageSchema = z.object({ autoDeploy: z.boolean() });

export const CORS_METHODS = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
  '*',
] as const;
const corsValue = z.string().trim().min(1).max(MAX_CORS_VALUE_LENGTH);
const corsValues = z.array(corsValue).max(MAX_CORS_VALUES);

export const corsSchema = z
  .object({
    allowOrigins: corsValues,
    allowHeaders: corsValues,
    allowMethods: z.array(z.enum(CORS_METHODS)).max(CORS_METHODS.length),
    exposeHeaders: corsValues,
    maxAge: z.number().int().min(0).max(MAX_CORS_MAX_AGE_SECONDS),
    allowCredentials: z.boolean(),
  })
  // The emulator answers 400 for this too; checking here names the field
  .refine((cors) => !(cors.allowCredentials && cors.allowOrigins.includes('*')), {
    path: ['allowCredentials'],
    message: 'Credentials cannot be allowed when every origin (*) is allowed',
  });

export const reimportApiSchema = z.object({
  body: z.string().trim().min(1).max(MAX_DEFINITION_LENGTH),
  failOnWarnings: z.boolean(),
});

export const routeSettingsSchema = z.object({
  throttling: z
    .object({ burstLimit: z.number().int().min(0), rateLimit: z.number().min(0) })
    .nullable()
    .optional(),
  detailedMetricsEnabled: z.boolean().optional(),
});

export const routeKeySettingsSchema = routeSettingsSchema.extend({
  routeKey: z.string().min(1).max(MAX_ROUTE_KEY_LENGTH),
});

export const deployHttpStageSchema = z.object({ description });

export const createRestApiSchema = z.object({
  name: apiName,
  description,
  endpointType: z.enum(['REGIONAL', 'EDGE', 'PRIVATE']),
  ipAddressType,
  securityPolicy: z.enum(SecurityPolicy).optional(),
});

export const createResourceSchema = z.object({
  parentId: z.string().min(1),
  pathPart: z
    .string()
    .max(MAX_PATH_PART_LENGTH)
    .regex(PATH_PART_PATTERN, 'Use letters, numbers and -._~ or a {parameter} in braces'),
});

export const restMethodName = z.enum(REST_METHODS);

export const createMethodSchema = z.object({
  httpMethod: restMethodName,
  integration: z.discriminatedUnion('type', [
    z.object({
      type: z.literal('lambda'),
      functionArn: lambdaArn,
      proxy: z.boolean(),
      grantPermission: z.boolean(),
    }),
    z.object({ type: z.literal('http'), method: restMethodName, url: httpUrl, proxy: z.boolean() }),
    z.object({ type: z.literal('mock') }),
  ]),
});

export const testInvokeSchema = z.object({
  pathWithQueryString: z.string().optional(),
  headers: z.record(z.string().min(1), z.string()).optional(),
  body: z.string().optional(),
});

export const deployRestApiSchema = z.object({
  stageName: restStageName,
  stageDescription: description,
  description,
});

export const tagsSchema = z.object({
  tags: z
    .record(z.string().min(1).max(MAX_TAG_KEY_LENGTH), z.string().max(MAX_TAG_VALUE_LENGTH))
    .refine((tags) => Object.keys(tags).length <= MAX_TAGS, {
      message: `An API can have up to ${MAX_TAGS} tags`,
    }),
});
