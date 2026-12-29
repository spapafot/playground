import { ExecutionStatus, LogLevel, StateMachineType } from '@aws-sdk/client-sfn';
import { z } from 'zod';
import { isReservedTagKey, RESERVED_TAG_PREFIX } from '../shared/tags.js';

// The limits of the Step Functions API
const MAX_DEFINITION_LENGTH = 1_048_576;
const MAX_FUNCTION_NAME_LENGTH = 64;
const MAX_INPUT_LENGTH = 262_144;
const MAX_DESCRIPTION_LENGTH = 256;
const MAX_ERROR_LENGTH = 256;
const MAX_CAUSE_LENGTH = 32_768;
const MAX_ALIAS_ROUTES = 2;
const FULL_WEIGHT = 100;
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_KMS_KEY_ID_LENGTH = 2048;

/** What the console takes for a new state machine or execution. */
const NAME_PATTERN = /^[\w-]{1,80}$/;
const VERSION_PATTERN = /^\d{1,10}$/;
/** A name with at least one character that is no digit, so it can't be taken for a version. */
const ALIAS_PATTERN = /^(?=.*[A-Za-z_.-])[\w.-]{1,80}$/;
const QUALIFIER_PATTERN = /^[\w.-]{1,80}$/;
/** What Step Functions takes. State machines and executions of the CLI can have such names. */
const STORED_NAME_PATTERN = /^[^\s:/<>{}[\]?*"#%\\^|~`$&,;]{1,80}$/;
const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;
const ROLE_ARN_PATTERN = /^arn:[^:]+:iam::\d{12}:role\/\S+$/;
const LOG_GROUP_NAME_PATTERN = /^[\w.\-/#]{1,512}$/;

const nameSchema = z
  .string()
  .regex(NAME_PATTERN, 'Names use 1 to 80 letters, numbers, dashes and underscores');
const storedNameSchema = z
  .string()
  .regex(STORED_NAME_PATTERN, 'Expected a name of up to 80 characters');
const versionSchema = z.string().regex(VERSION_PATTERN, 'Expected a version number');
const aliasSchema = z
  .string()
  .regex(ALIAS_PATTERN, 'Alias names use 1 to 80 letters, numbers and . _ -, and not only numbers');
const descriptionSchema = z.string().max(MAX_DESCRIPTION_LENGTH);
const definitionSchema = z.string().min(1).max(MAX_DEFINITION_LENGTH);
const kmsKeyIdSchema = z.string().min(1).max(MAX_KMS_KEY_ID_LENGTH).nullable();
const typeSchema = z.enum(StateMachineType);

const settingsShape = {
  definition: definitionSchema,
  roleArn: z.string().regex(ROLE_ARN_PATTERN, 'Expected the ARN of an IAM role'),
  logging: z
    .object({
      level: z.enum(LogLevel),
      includesExecutionData: z.boolean(),
      logGroupName: z
        .string()
        .regex(LOG_GROUP_NAME_PATTERN, 'Log group names use letters, numbers and . _ - / #')
        .nullable(),
    })
    .refine(({ level, logGroupName }) => level === 'OFF' || logGroupName !== null, {
      message: 'Logging needs a log group',
      path: ['logGroupName'],
    }),
  isTracingEnabled: z.boolean(),
  kmsKeyId: kmsKeyIdSchema,
};

const tagsSchema = z
  .record(
    z
      .string()
      .min(1)
      .max(MAX_TAG_KEY_LENGTH)
      .refine((key) => !isReservedTagKey(key), {
        message: `Tag keys can't start with "${RESERVED_TAG_PREFIX}"`,
      }),
    z.string().max(MAX_TAG_VALUE_LENGTH),
  )
  .refine((tags) => Object.keys(tags).length <= MAX_TAGS, {
    message: `A state machine has at most ${MAX_TAGS} tags`,
  });

export const createStateMachineSchema = z.object({
  ...settingsShape,
  name: nameSchema,
  type: typeSchema,
  tags: tagsSchema.optional(),
  publishesVersion: z.boolean().default(false),
});

export const updateStateMachineSchema = z.object({
  ...z.object(settingsShape).partial().shape,
  // Stored values, which the CLI may have set to something that this API would refuse
  loaded: z
    .object({
      definition: z.string(),
      logging: z.object({
        level: z.enum(LogLevel),
        includesExecutionData: z.boolean(),
        logGroupName: z.string().nullable(),
      }),
      kmsKeyId: z.string().nullable(),
    })
    .partial()
    .optional(),
});

export const validateDefinitionSchema = z.object({
  // Empty texts get the diagnostics of Step Functions too
  definition: z.string().max(MAX_DEFINITION_LENGTH),
  type: typeSchema,
});

export const setTagsSchema = z.object({
  tags: tagsSchema,
  loaded: z.record(z.string(), z.string()).optional(),
});

/** Every member is a text or a list of texts, as the web's saveWithServiceRole sends them. */
const roleUsageShape = {
  definition: z.string().max(MAX_DEFINITION_LENGTH),
  stateMachineName: storedNameSchema,
  features: z.array(z.enum(['logging', 'tracing'])).default([]),
  kmsKeyId: z.string().max(MAX_KMS_KEY_ID_LENGTH).default(''),
};

export const rolePermissionsSchema = z.object(roleUsageShape);
export const roleNameSchema = z
  .string()
  .regex(ROLE_NAME_PATTERN, 'Role names use 1 to 64 letters, numbers, +=,.@_-');
export const createRoleSchema = z.object({ ...roleUsageShape, roleName: roleNameSchema });

export const publishVersionSchema = z.object({ description: descriptionSchema.default('') });

const routesSchema = z
  .array(z.object({ version: versionSchema, weight: z.int().min(0).max(FULL_WEIGHT) }))
  .min(1)
  .max(MAX_ALIAS_ROUTES)
  .refine((routes) => routes.reduce((sum, { weight }) => sum + weight, 0) === FULL_WEIGHT, {
    message: `The weights have to add up to ${FULL_WEIGHT}`,
  })
  .refine((routes) => new Set(routes.map(({ version }) => version)).size === routes.length, {
    message: 'Choose two different versions',
  });

export const createAliasSchema = z.object({
  name: aliasSchema,
  description: descriptionSchema.default(''),
  routes: routesSchema,
});

export const updateAliasSchema = z
  .object({
    description: descriptionSchema,
    routes: routesSchema,
    loadedRoutes: z.array(z.object({ version: z.string(), weight: z.number() })),
  })
  .partial()
  .refine(({ description, routes }) => description !== undefined || routes !== undefined, {
    message: 'Give a description or routes',
  });

export const listExecutionsSchema = z.object({
  status: z.enum(ExecutionStatus).optional(),
  qualifier: z.string().regex(QUALIFIER_PATTERN).optional(),
  nextToken: z.string().min(1).optional(),
});

export const eventsQuerySchema = z.object({ nextToken: z.string().min(1).optional() });

export const startExecutionSchema = z.object({
  name: nameSchema.optional(),
  input: z.string().max(MAX_INPUT_LENGTH),
  qualifier: z.string().regex(QUALIFIER_PATTERN).optional(),
});

export const stopExecutionSchema = z.object({
  error: z.string().max(MAX_ERROR_LENGTH).optional(),
  cause: z.string().max(MAX_CAUSE_LENGTH).optional(),
});

/** The API makes ARNs from these, so a name with a colon would address something else. */
/** `functionName` leaves only the state machines that call this Lambda function. */
export const stateMachinesQuery = z.object({
  functionName: z.string().min(1).max(MAX_FUNCTION_NAME_LENGTH).optional(),
});

export const stateMachineParams = z.object({ name: storedNameSchema });
export const versionParams = stateMachineParams.extend({ version: versionSchema });
export const aliasParams = stateMachineParams.extend({ alias: aliasSchema });
export const executionParams = stateMachineParams.extend({
  execution: storedNameSchema,
});
export const roleParams = z.object({ roleName: roleNameSchema });
