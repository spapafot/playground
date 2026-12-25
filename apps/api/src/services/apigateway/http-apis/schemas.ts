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

const MAX_WIZARD_ITEMS = 50;
const MAX_CORS_VALUES = 100;
const MAX_CORS_VALUE_LENGTH = 1024;
/** API Gateway's upper bound for Access-Control-Max-Age (one day). */
const MAX_CORS_MAX_AGE_SECONDS = 86400;
/** Far above real OpenAPI definitions; keeps one pasted file from filling the API's memory. */
const MAX_DEFINITION_LENGTH = 5 * 1024 * 1024;
const MAX_ROUTE_KEY_LENGTH = 1024;

/** "/", or segments without blanks or empty parts, or the catch-all "$default" route. */
const ROUTE_PATH_PATTERN = /^(\$default|\/|(\/[^\s/]+)+)$/;
const HTTP_STAGE_NAME_PATTERN = /^(\$default|[A-Za-z0-9_-]+)$/;

const routePath = z
  .string()
  .regex(ROUTE_PATH_PATTERN, 'Enter a path that starts with "/", or $default');
const httpStageName = z
  .string()
  .max(MAX_STAGE_NAME_LENGTH)
  .regex(HTTP_STAGE_NAME_PATTERN, 'Stage names use letters, numbers, - and _, or $default');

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

/** Only what changes. */
export const updateRouteSchema = z.object({
  method: routeMethod.optional(),
  path: routePath.optional(),
  integrationId: z.string().min(1).nullable().optional(),
});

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

const loadedCorsValues = z.array(z.string()).optional();

/** Only the settings that change. */
export const corsSchema = z
  .object({
    allowOrigins: corsValues.optional(),
    allowHeaders: corsValues.optional(),
    allowMethods: z.array(z.enum(CORS_METHODS)).max(CORS_METHODS.length).optional(),
    exposeHeaders: corsValues.optional(),
    maxAge: z.number().int().min(0).max(MAX_CORS_MAX_AGE_SECONDS).optional(),
    allowCredentials: z.boolean().optional(),
    loaded: z
      .object({
        allowOrigins: loadedCorsValues,
        allowHeaders: loadedCorsValues,
        allowMethods: loadedCorsValues,
        exposeHeaders: loadedCorsValues,
      })
      .optional(),
  })
  // The emulator answers 400 for this too; checking here names the field
  .refine((cors) => !(cors.allowCredentials && cors.allowOrigins?.includes('*')), {
    path: ['allowCredentials'],
    message: 'Credentials cannot be allowed when every origin (*) is allowed',
  });

export const reimportApiSchema = z.object({
  body: z.string().trim().min(1).max(MAX_DEFINITION_LENGTH),
  failOnWarnings: z.boolean(),
});

/** Only what changes: one limit, both, or null for no throttling. */
export const routeSettingsSchema = z.object({
  throttling: z
    .object({
      burstLimit: z.number().int().min(0).optional(),
      rateLimit: z.number().min(0).optional(),
    })
    .nullable()
    .optional(),
  detailedMetricsEnabled: z.boolean().optional(),
  loaded: z.object({ throttling: z.boolean() }).optional(),
});

export const routeKeySettingsSchema = routeSettingsSchema.extend({
  routeKey: z.string().min(1).max(MAX_ROUTE_KEY_LENGTH),
});

export const deployHttpStageSchema = z.object({ description });
