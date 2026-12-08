import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../validation.js';
import { SUPPORTED_RUNTIMES } from './default-code.js';
import type { LambdaService } from './lambda-service.js';

const MAX_FUNCTION_NAME_LENGTH = 64;
const FUNCTION_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const MIN_MEMORY_MB = 128;
const MAX_MEMORY_MB = 10240;
const MIN_EPHEMERAL_STORAGE_MB = 512;
const MAX_EPHEMERAL_STORAGE_MB = 10240;
const MAX_TIMEOUT_SECONDS = 900;
const MAX_DESCRIPTION_LENGTH = 256;
const MAX_HANDLER_LENGTH = 128;
// Lambda's rule for environment variable keys: a letter, then letters, digits or underscores
const ENVIRONMENT_KEY_PATTERN = /^[a-zA-Z]\w+$/;
const MAX_PAYLOAD_BYTES = 6 * 1024 * 1024;
const MAX_FILE_PATH_LENGTH = 512;
const MAX_CHANGED_FILES = 500;
const MAX_ALIAS_NAME_LENGTH = 128;
const ALIAS_NAME_PATTERN = /^(?!\d+$)[a-zA-Z0-9_-]+$/;
const VERSION_PATTERN = /^(\$LATEST|\d+)$/;
const PUBLISHED_VERSION_PATTERN = /^\d+$/;
/** A version number, "$LATEST" or an alias name. */
const QUALIFIER_PATTERN = /^[\w$-]+$/;
const MAX_WEIGHT_PERCENT = 100;
const MAX_BATCH_SIZE = 10_000;
const MAX_BATCHING_WINDOW_SECONDS = 300;
const MIN_MAXIMUM_CONCURRENCY = 2;
const MAX_MAXIMUM_CONCURRENCY = 1000;
const MAX_FILTERS = 5;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
/** One day at one-minute periods; the Monitor ranges stay far below it. */
const MAX_POINTS_PER_METRIC = 1440;
const MAX_STATEMENT_ID_LENGTH = 100;
// AddPermission's rule for statement IDs, in AWS and the emulator alike
const STATEMENT_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const PRINCIPAL_PATTERN = /^\S+$/;
const ACCOUNT_ID_PATTERN = /^\d{12}$/;
const INVOKE_ACTION = 'lambda:InvokeFunction';

const functionNameSchema = z
  .string()
  .min(1)
  .max(MAX_FUNCTION_NAME_LENGTH)
  .regex(FUNCTION_NAME_PATTERN, 'Function names use letters, numbers, hyphens and underscores');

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

function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

const invokeSchema = z.object({
  payload: z.string().max(MAX_PAYLOAD_BYTES).refine(isJson, 'The event must be valid JSON'),
  invocationType: z.enum(['RequestResponse', 'Event']).default('RequestResponse'),
  qualifier: z.string().regex(QUALIFIER_PATTERN).optional(),
});

function isSafeArchivePath(path: string): boolean {
  const segments = path.split('/');
  return (
    !path.startsWith('/') &&
    !path.includes('\\') &&
    !segments.some((part) => part === '..' || part === '')
  );
}

const deployCodeSchema = z.object({
  files: z
    .array(
      z.object({
        path: z
          .string()
          .min(1)
          .max(MAX_FILE_PATH_LENGTH)
          .refine(isSafeArchivePath, 'Use a relative path without empty or ".." segments'),
        content: z.string(),
      }),
    )
    .min(1)
    .max(MAX_CHANGED_FILES),
});

const qualifierQuerySchema = z.object({
  qualifier: z.string().regex(QUALIFIER_PATTERN).optional(),
});

const eventSourceQuerySchema = z.object({
  eventSourceArn: z.string().startsWith('arn:', 'Enter an ARN'),
});

const createEventSourceMappingSchema = z.object({
  eventSourceArn: z.string().startsWith('arn:', 'Enter an ARN'),
  enabled: z.boolean(),
  batchSize: z.number().int().min(1).max(MAX_BATCH_SIZE).optional(),
  maximumBatchingWindowInSeconds: z
    .number()
    .int()
    .min(0)
    .max(MAX_BATCHING_WINDOW_SECONDS)
    .optional(),
  maximumConcurrency: z
    .number()
    .int()
    .min(MIN_MAXIMUM_CONCURRENCY)
    .max(MAX_MAXIMUM_CONCURRENCY)
    .optional(),
  reportBatchItemFailures: z.boolean().optional(),
  filterPatterns: z
    .array(z.string().refine(isJson, 'Each filter must be valid JSON'))
    .max(MAX_FILTERS)
    .optional(),
});

const updateEventSourceMappingSchema = z.object({
  enabled: z.boolean().optional(),
  batchSize: z.number().int().min(1).max(MAX_BATCH_SIZE).optional(),
  maximumBatchingWindowInSeconds: z
    .number()
    .int()
    .min(0)
    .max(MAX_BATCHING_WINDOW_SECONDS)
    .optional(),
  maximumConcurrency: z
    .number()
    .int()
    .min(MIN_MAXIMUM_CONCURRENCY)
    .max(MAX_MAXIMUM_CONCURRENCY)
    .nullable()
    .optional(),
});

const publishVersionSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
});

const aliasFieldsSchema = z.object({
  functionVersion: z.string().regex(VERSION_PATTERN, 'Choose $LATEST or a version number'),
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  additionalVersion: z
    .object({
      version: z.string().regex(PUBLISHED_VERSION_PATTERN, 'Choose a published version'),
      weight: z.number().min(0).max(MAX_WEIGHT_PERCENT),
    })
    .optional(),
});

const createAliasSchema = aliasFieldsSchema.extend({
  name: z
    .string()
    .min(1)
    .max(MAX_ALIAS_NAME_LENGTH)
    .regex(ALIAS_NAME_PATTERN, 'Alias names use letters, numbers, - and _ and are not only digits'),
});

/** Epoch milliseconds as query text, the way the logs routes take times. */
const wholeNumberText = z
  .string()
  .regex(WHOLE_NUMBER_PATTERN, 'Expected a whole number')
  .transform(Number);

const metricsQuerySchema = z
  .object({
    startTime: wholeNumberText,
    endTime: wholeNumberText,
    // CloudWatch keeps Lambda metrics at one-minute resolution
    period: wholeNumberText.pipe(z.number().min(SECONDS_PER_MINUTE).multipleOf(SECONDS_PER_MINUTE)),
  })
  .refine((query) => query.endTime > query.startTime, {
    message: 'endTime must be after startTime',
    path: ['endTime'],
  })
  .refine(
    (query) =>
      (query.endTime - query.startTime) / (query.period * MS_PER_SECOND) <= MAX_POINTS_PER_METRIC,
    { message: 'Choose a longer period for this time range', path: ['period'] },
  );

const permissionFieldsSchema = z.object({
  principal: z.string().min(1).regex(PRINCIPAL_PATTERN, 'A principal has no spaces'),
  action: z.literal(INVOKE_ACTION),
  sourceArn: z.string().startsWith('arn:', 'Enter an ARN').optional(),
  sourceAccount: z.string().regex(ACCOUNT_ID_PATTERN, 'Enter a 12-digit account ID').optional(),
});

const addPermissionSchema = permissionFieldsSchema.extend({
  statementId: z
    .string()
    .min(1)
    .max(MAX_STATEMENT_ID_LENGTH)
    .regex(STATEMENT_ID_PATTERN, 'Statement IDs use letters, numbers, hyphens and underscores'),
});

const functionUrlSchema = z.object({
  authType: z.enum(['NONE', 'AWS_IAM']),
  invokeMode: z.enum(['BUFFERED', 'RESPONSE_STREAM']).optional(),
});

export function createLambdaRoutes(service: LambdaService) {
  return new Hono()
    .get('/functions', async (context) =>
      context.json({ functions: await service.listFunctions() }),
    )
    .post('/functions', validate('json', createFunctionSchema), async (context) => {
      const created = await service.createFunction(context.req.valid('json'));
      return context.json({ function: created }, 201);
    })
    .get('/functions/:name', validate('query', qualifierQuerySchema), async (context) => {
      const { qualifier } = context.req.valid('query');
      return context.json({
        function: await service.getFunction(context.req.param('name'), qualifier),
      });
    })
    .delete('/functions/:name', async (context) => {
      await service.deleteFunction(context.req.param('name'));
      return context.body(null, 204);
    })
    .get('/functions/:name/code', validate('query', qualifierQuerySchema), async (context) => {
      const { qualifier } = context.req.valid('query');
      return context.json({
        code: await service.getFunctionCode(context.req.param('name'), qualifier),
      });
    })
    .put('/functions/:name/code', validate('json', deployCodeSchema), async (context) => {
      const { files } = context.req.valid('json');
      return context.json({
        function: await service.deployFunctionCode(context.req.param('name'), files),
      });
    })
    .patch(
      '/functions/:name/configuration',
      validate('json', updateConfigurationSchema),
      async (context) =>
        context.json({
          function: await service.updateConfiguration(
            context.req.param('name'),
            context.req.valid('json'),
          ),
        }),
    )
    .post('/functions/:name/invoke', validate('json', invokeSchema), async (context) =>
      context.json({
        result: await service.invokeFunction(context.req.param('name'), context.req.valid('json')),
      }),
    )
    .get('/functions/:name/policy', validate('query', qualifierQuerySchema), async (context) => {
      const { qualifier } = context.req.valid('query');
      return context.json({
        policy: await service.getPolicy(context.req.param('name'), qualifier),
      });
    })
    .post(
      '/functions/:name/policy/statements',
      validate('json', addPermissionSchema),
      async (context) => {
        const statement = await service.addPermission(
          context.req.param('name'),
          context.req.valid('json'),
        );
        return context.json({ statement }, 201);
      },
    )
    .put(
      '/functions/:name/policy/statements/:sid',
      validate('json', permissionFieldsSchema),
      async (context) =>
        context.json({
          statement: await service.replacePermission(
            context.req.param('name'),
            context.req.param('sid'),
            context.req.valid('json'),
          ),
        }),
    )
    .delete('/functions/:name/policy/statements/:sid', async (context) => {
      await service.removePermission(context.req.param('name'), context.req.param('sid'));
      return context.body(null, 204);
    })
    .get('/functions/:name/event-source-mappings', async (context) =>
      context.json({
        eventSourceMappings: await service.listEventSourceMappings(context.req.param('name')),
      }),
    )
    .post(
      '/functions/:name/event-source-mappings',
      validate('json', createEventSourceMappingSchema),
      async (context) => {
        const created = await service.createEventSourceMapping(
          context.req.param('name'),
          context.req.valid('json'),
        );
        return context.json({ eventSourceMapping: created }, 201);
      },
    )
    .get('/event-source-mappings', validate('query', eventSourceQuerySchema), async (context) =>
      context.json({
        eventSourceMappings: await service.listEventSourceMappingsForSource(
          context.req.valid('query').eventSourceArn,
        ),
      }),
    )
    .patch(
      '/event-source-mappings/:uuid',
      validate('json', updateEventSourceMappingSchema),
      async (context) =>
        context.json({
          eventSourceMapping: await service.updateEventSourceMapping(
            context.req.param('uuid'),
            context.req.valid('json'),
          ),
        }),
    )
    .delete('/event-source-mappings/:uuid', async (context) => {
      await service.deleteEventSourceMapping(context.req.param('uuid'));
      return context.body(null, 204);
    })
    .get('/functions/:name/versions', async (context) =>
      context.json({ versions: await service.listVersions(context.req.param('name')) }),
    )
    .post('/functions/:name/versions', validate('json', publishVersionSchema), async (context) => {
      const version = await service.publishVersion(
        context.req.param('name'),
        context.req.valid('json').description,
      );
      return context.json({ version }, 201);
    })
    .delete('/functions/:name/versions/:version', async (context) => {
      const version = context.req.param('version');
      if (!PUBLISHED_VERSION_PATTERN.test(version)) {
        return context.json(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'version: only published versions can be deleted',
            },
          },
          400,
        );
      }
      await service.deleteFunction(context.req.param('name'), version);
      return context.body(null, 204);
    })
    .get('/functions/:name/aliases', async (context) =>
      context.json({ aliases: await service.listAliases(context.req.param('name')) }),
    )
    .post('/functions/:name/aliases', validate('json', createAliasSchema), async (context) => {
      const alias = await service.createAlias(context.req.param('name'), context.req.valid('json'));
      return context.json({ alias }, 201);
    })
    .get('/functions/:name/aliases/:alias', async (context) =>
      context.json({
        alias: await service.getAlias(context.req.param('name'), context.req.param('alias')),
      }),
    )
    .patch(
      '/functions/:name/aliases/:alias',
      validate('json', aliasFieldsSchema),
      async (context) =>
        context.json({
          alias: await service.updateAlias(
            context.req.param('name'),
            context.req.param('alias'),
            context.req.valid('json'),
          ),
        }),
    )
    .delete('/functions/:name/aliases/:alias', async (context) => {
      await service.deleteAlias(context.req.param('name'), context.req.param('alias'));
      return context.body(null, 204);
    })
    .get('/functions/:name/url', async (context) =>
      context.json({ functionUrl: await service.getFunctionUrlConfig(context.req.param('name')) }),
    )
    .put('/functions/:name/url', validate('json', functionUrlSchema), async (context) =>
      context.json({
        functionUrl: await service.putFunctionUrlConfig(
          context.req.param('name'),
          context.req.valid('json'),
        ),
      }),
    )
    .delete('/functions/:name/url', async (context) => {
      await service.deleteFunctionUrlConfig(context.req.param('name'));
      return context.body(null, 204);
    })
    .get('/functions/:name/invocations', async (context) =>
      context.json({ invocations: await service.listRecentInvocations(context.req.param('name')) }),
    )
    .get('/functions/:name/metrics', validate('query', metricsQuerySchema), async (context) => {
      const { startTime, endTime, period } = context.req.valid('query');
      return context.json({
        metrics: await service.getFunctionMetrics(context.req.param('name'), {
          startTime: new Date(startTime),
          endTime: new Date(endTime),
          period,
        }),
      });
    });
}
