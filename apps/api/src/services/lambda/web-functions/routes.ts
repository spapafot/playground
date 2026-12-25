import { GetWebFunctionCommand } from '@aws-sdk/client-lambda-web';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { roleArnSchema, roleChoiceSchema } from '../execution-role/new-role.js';
import { tagsSchema } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  createWebEndpoint,
  deleteWebEndpoint,
  getWebEndpoint,
  updateWebEndpoint,
} from './endpoints-service.js';
import {
  deleteWebResourcePolicy,
  getWebResourcePolicy,
  putWebResourcePolicy,
} from './resource-policy-service.js';
import { createWebRevision, deleteWebRevision, getWebRevision } from './revisions-service.js';
import {
  createWebFunction,
  deleteWebFunction,
  getWebAccountSettings,
  getWebFunction,
  listWebFunctions,
} from './web-functions-service.js';

const NAME_PATTERN = /^[a-zA-Z0-9-_]{1,64}$/;
const ENVIRONMENT_KEY_PATTERN = /^[a-zA-Z]\w*$/;
/** Web Functions take a connector version: <connector ARN>:<version>. */
const CONNECTOR_VERSION_ARN_PATTERN =
  /^arn:[\w-]+:lambda:[\w-]+:\d{12}:network-connector:[\w-]+:\d+$/;
const MAX_TIMEOUT_SECONDS = 900;
const MAX_RATE_LIMIT = 10_000;
const SMALL_RATE_LIMIT_STEP = 100;
const LARGE_RATE_LIMIT_STEP = 1000;
const MIN_ENVIRONMENTS = 2;
const MAX_ENVIRONMENTS = 10_000;
const MAX_REVISION_WEIGHTS = 10;
const FULL_WEIGHT = 100;
const MAX_DESCRIPTION_LENGTH = 256;
/** The runtimes whose web servers the emulator runs. */
const WEB_RUNTIMES = [
  'nodejs26.x',
  'nodejs24.x',
  'nodejs22.x',
  'nodejs20.x',
  'nodejs18.x',
] as const;

const nameSchema = z
  .string()
  .regex(NAME_PATTERN, 'Names use letters, numbers, hyphens and underscores');
const descriptionSchema = z.string().max(MAX_DESCRIPTION_LENGTH).optional();
const revisionSettingsSchema = z.object({
  description: descriptionSchema,
  s3Bucket: z.string().min(1),
  s3Key: z.string().min(1),
  runtime: z.enum(WEB_RUNTIMES),
  timeoutSeconds: z.number().int().min(1).max(MAX_TIMEOUT_SECONDS).optional(),
  environment: z
    .record(z.string().regex(ENVIRONMENT_KEY_PATTERN, 'Keys start with a letter'), z.string())
    .default({}),
  networkConnectorArn: z
    .string()
    .regex(CONNECTOR_VERSION_ARN_PATTERN, 'Enter the ARN of a network connector version')
    .optional(),
});
const endpointModesSchema = z.object({
  authType: z.enum(['ApplicationManaged', 'IamAuth']),
  autoDeploymentMode: z.enum(['Disabled', 'LatestRevision']),
});
const createFunctionSchema = revisionSettingsSchema.extend({
  functionName: nameSchema,
  executionRole: roleChoiceSchema,
  endpoint: endpointModesSchema.extend({ name: nameSchema }).nullable(),
  tags: tagsSchema.default({}),
});
const createRevisionSchema = revisionSettingsSchema.extend({
  executionRoleArn: roleArnSchema,
  /** The latest revision when the form opened, null for a function without one. */
  loaded: z.object({ latestRevisionId: z.string().min(1).nullable() }).optional(),
});
/** The service takes 0, 100 to 1000 in steps of 100, and 1000 to 10000 in steps of 1000. */
function isAllowedRateLimit(rateLimit: number): boolean {
  if (rateLimit === 0) return true;
  const step = rateLimit <= LARGE_RATE_LIMIT_STEP ? SMALL_RATE_LIMIT_STEP : LARGE_RATE_LIMIT_STEP;
  return rateLimit % step === 0;
}

const endpointSettingsSchema = endpointModesSchema.extend({
  description: descriptionSchema,
  revisionWeights: z
    .array(
      z.object({ revisionId: z.string().min(1), weight: z.number().int().min(0).max(FULL_WEIGHT) }),
    )
    .min(1)
    .max(MAX_REVISION_WEIGHTS)
    .refine((weights) => weights.reduce((sum, item) => sum + item.weight, 0) === FULL_WEIGHT, {
      message: 'The weights must add up to 100',
    })
    .optional(),
  // null removes the limit
  rateLimit: z
    .number()
    .int()
    .min(0)
    .max(MAX_RATE_LIMIT)
    .refine(isAllowedRateLimit, {
      message: 'Choose 0, a multiple of 100 up to 1000, or a multiple of 1000 up to 10000',
    })
    .nullable()
    .optional(),
  maxEnvironments: z
    .number()
    .int()
    .min(MIN_ENVIRONMENTS)
    .max(MAX_ENVIRONMENTS)
    .nullable()
    .optional(),
});
/** What is left out stays as it is. */
const updateEndpointSchema = endpointSettingsSchema.partial().extend({
  loaded: z
    .object({
      revisionWeights: z.array(z.object({ revisionId: z.string(), weight: z.number() })),
    })
    .optional(),
});
const policySchema = z.object({
  policy: z.string().refine((text) => {
    try {
      return typeof JSON.parse(text) === 'object';
    } catch {
      return false;
    }
  }, 'The policy must be a JSON document'),
  /** The policy as the editor opened with it, null for none. */
  loaded: z.string().nullable().optional(),
});

async function functionArn(context: LambdaContext, functionName: string): Promise<string> {
  const { functionArn: arn } = await context
    .lambdaWeb()
    .send(new GetWebFunctionCommand({ functionName }));
  return arn ?? '';
}

/** Web Functions (/web-functions): functions, their revisions, endpoints and policy. */
export function createWebFunctionsRoutes(context: LambdaContext): Hono {
  const routes = new Hono();
  const base = '/web-functions/:name';

  routes.get('/web-functions', async (c) =>
    c.json({ webFunctions: await listWebFunctions(context) }),
  );
  routes.get('/web-account-settings', async (c) =>
    c.json({ settings: await getWebAccountSettings(context) }),
  );
  routes.post('/web-functions', validate('json', createFunctionSchema), async (c) =>
    c.json({ webFunction: await createWebFunction(context, c.req.valid('json')) }, 201),
  );
  routes.get(base, async (c) =>
    c.json({ webFunction: await getWebFunction(context, c.req.param('name')) }),
  );
  routes.delete(base, async (c) => {
    await deleteWebFunction(context, c.req.param('name'));
    return c.body(null, 204);
  });

  routes.post(`${base}/revisions`, validate('json', createRevisionSchema), async (c) =>
    c.json(
      { revision: await createWebRevision(context, c.req.param('name'), c.req.valid('json')) },
      201,
    ),
  );
  routes.get(`${base}/revisions/:revisionId`, async (c) =>
    c.json({
      revision: await getWebRevision(context, c.req.param('name'), c.req.param('revisionId')),
    }),
  );
  routes.delete(`${base}/revisions/:revisionId`, async (c) => {
    await deleteWebRevision(context, c.req.param('name'), c.req.param('revisionId'));
    return c.body(null, 204);
  });

  routes.post(
    `${base}/endpoints`,
    validate('json', endpointSettingsSchema.extend({ name: nameSchema })),
    async (c) =>
      c.json(
        { endpoint: await createWebEndpoint(context, c.req.param('name'), c.req.valid('json')) },
        201,
      ),
  );
  routes.get(`${base}/endpoints/:endpoint`, async (c) =>
    c.json({
      endpoint: await getWebEndpoint(context, c.req.param('name'), c.req.param('endpoint')),
    }),
  );
  routes.put(`${base}/endpoints/:endpoint`, validate('json', updateEndpointSchema), async (c) => {
    await updateWebEndpoint(
      context,
      c.req.param('name'),
      c.req.param('endpoint'),
      c.req.valid('json'),
    );
    return c.body(null, 204);
  });
  routes.delete(`${base}/endpoints/:endpoint`, async (c) => {
    await deleteWebEndpoint(context, c.req.param('name'), c.req.param('endpoint'));
    return c.body(null, 204);
  });

  routes.get(`${base}/policy`, async (c) =>
    c.json({
      policy: await getWebResourcePolicy(context, await functionArn(context, c.req.param('name'))),
    }),
  );
  routes.put(`${base}/policy`, validate('json', policySchema), async (c) => {
    const arn = await functionArn(context, c.req.param('name'));
    const { policy, loaded } = c.req.valid('json');
    await putWebResourcePolicy(context, arn, policy, loaded);
    return c.body(null, 204);
  });
  routes.delete(`${base}/policy`, async (c) => {
    await deleteWebResourcePolicy(context, await functionArn(context, c.req.param('name')));
    return c.body(null, 204);
  });

  return routes;
}
