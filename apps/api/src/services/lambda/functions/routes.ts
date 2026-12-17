import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import {
  functionNameSchema,
  MAX_DESCRIPTION_LENGTH,
  qualifierQuerySchema,
} from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { SUPPORTED_RUNTIMES } from './default-code.js';
import {
  createFunction,
  deleteFunction,
  getFunction,
  listFunctions,
  updateConfiguration,
} from './functions-service.js';

const MIN_MEMORY_MB = 128;
const MAX_MEMORY_MB = 10240;
const MIN_EPHEMERAL_STORAGE_MB = 512;
const MAX_EPHEMERAL_STORAGE_MB = 10240;
const MAX_TIMEOUT_SECONDS = 900;
const MAX_HANDLER_LENGTH = 128;
// Lambda's rule for environment variable keys: a letter, then letters, digits or underscores
const ENVIRONMENT_KEY_PATTERN = /^[a-zA-Z]\w+$/;

const roleArnSchema = z.string().startsWith('arn:', 'Enter a role ARN');
const runtimeSchema = z.enum(SUPPORTED_RUNTIMES);

const createFunctionSchema = z.object({
  functionName: functionNameSchema,
  runtime: runtimeSchema,
  architecture: z.enum(['x86_64', 'arm64']).default('x86_64'),
  executionRole: z.discriminatedUnion('type', [
    z.object({ type: z.literal('create') }),
    z.object({ type: z.literal('existing'), roleArn: roleArnSchema }),
  ]),
});

const updateConfigurationSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  memorySize: z.number().int().min(MIN_MEMORY_MB).max(MAX_MEMORY_MB).optional(),
  timeout: z.number().int().min(1).max(MAX_TIMEOUT_SECONDS).optional(),
  ephemeralStorageSize: z
    .number()
    .int()
    .min(MIN_EPHEMERAL_STORAGE_MB)
    .max(MAX_EPHEMERAL_STORAGE_MB)
    .optional(),
  role: roleArnSchema.optional(),
  environment: z
    .record(
      z
        .string()
        .regex(ENVIRONMENT_KEY_PATTERN, 'Keys start with a letter and use letters, digits and _'),
      z.string(),
    )
    .optional(),
  runtime: runtimeSchema.optional(),
  handler: z.string().min(1).max(MAX_HANDLER_LENGTH).optional(),
});

/** Functions: list, create, read, delete and configuration (/functions). */
export function createFunctionsRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions', async (c) => c.json({ functions: await listFunctions(context) }));

  routes.post('/functions', validate('json', createFunctionSchema), async (c) =>
    c.json({ function: await createFunction(context, c.req.valid('json')) }, 201),
  );

  routes.get('/functions/:name', validate('query', qualifierQuerySchema), async (c) => {
    const { qualifier } = c.req.valid('query');
    return c.json({ function: await getFunction(context, c.req.param('name'), qualifier) });
  });

  routes.delete('/functions/:name', async (c) => {
    await deleteFunction(context, c.req.param('name'));
    return c.body(null, 204);
  });

  routes.patch(
    '/functions/:name/configuration',
    validate('json', updateConfigurationSchema),
    async (c) =>
      c.json({
        function: await updateConfiguration(context, c.req.param('name'), c.req.valid('json')),
      }),
  );

  return routes;
}
