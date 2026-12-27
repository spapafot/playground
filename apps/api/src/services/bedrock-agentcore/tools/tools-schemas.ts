import type { SchemaDefinition } from '@aws-sdk/client-bedrock-agentcore-control';
import { z } from 'zod';
import { authorizerSchema, newAuthorizerSchema } from '../shared/jwt-authorizer.js';
import {
  API_KEY_PROVIDER_ARN_PATTERN,
  OAUTH_PROVIDER_ARN_PATTERN,
} from '../shared/provider-arns.js';
import { resourceArnSchema, tagsSchema } from '../shared/tags-service.js';
import { POLICY_ENGINE_MODES } from './gateways-service.js';

// The emulator's (and AWS's) rules, from its validation messages
const TOOL_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const BUNDLE_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,99}$/;
const GATEWAY_NAME_PATTERN = /^([0-9a-zA-Z][-]?){1,48}$/;
const TARGET_NAME_PATTERN = /^([0-9a-zA-Z][-]?){1,100}$/;
const MCP_ENDPOINT_PATTERN = /^https:\/\/.+/;
const ROLE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::([0-9]{12})?:role\/.+$/;
const LAMBDA_ARN_PATTERN = /^arn:aws(-[^:]+)?:lambda:[a-z0-9-]+:[0-9]{12}:function:.+$/;
// A recording needs a prefix after the bucket (the emulator refuses an empty one)
const RECORDING_S3_URI_PATTERN = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]\/.+$/;

/** "s3://bucket/prefix/": where a browser writes its session recordings. */
export const recordingS3UriSchema = z
  .string()
  .regex(
    RECORDING_S3_URI_PATTERN,
    'Enter an S3 URI with a prefix, such as s3://bucket/recordings/',
  );

const MAX_BROWSER_DESCRIPTION_LENGTH = 4096;
const MAX_GATEWAY_DESCRIPTION_LENGTH = 200;
/** Of the description and of a commit message. */
const MAX_BUNDLE_TEXT_LENGTH = 500;
const MAX_ARN_LENGTH = 2048;
const MAX_VALUE_LENGTH = 256;
const MAX_LIST_LENGTH = 50;

const roleArnSchema = z.string().regex(ROLE_ARN_PATTERN, 'Expected an IAM role ARN');
const providerArnSchema = z
  .string()
  .min(1)
  .max(MAX_ARN_LENGTH)
  .startsWith('arn:', 'Expected an ARN');
const valueListSchema = z.array(z.string().min(1).max(MAX_VALUE_LENGTH)).max(MAX_LIST_LENGTH);

const toolNameSchema = z
  .string()
  .regex(TOOL_NAME_PATTERN, 'Start with a letter; use up to 48 letters, numbers and underscores');

export const createBrowserSchema = z
  .object({
    name: toolNameSchema,
    description: z.string().min(1).max(MAX_BROWSER_DESCRIPTION_LENGTH).optional(),
    executionRoleArn: roleArnSchema.optional(),
    recordingS3Uri: recordingS3UriSchema.optional(),
    tags: tagsSchema.optional(),
  })
  .refine((input) => !input.recordingS3Uri || input.executionRoleArn, {
    message: 'A recording needs an execution role',
    path: ['executionRoleArn'],
  });

export const createBrowserProfileSchema = z.object({
  name: toolNameSchema,
  description: z.string().min(1).max(MAX_BROWSER_DESCRIPTION_LENGTH).optional(),
  tags: tagsSchema.optional(),
});

const gatewayDescriptionSchema = z.string().min(1).max(MAX_GATEWAY_DESCRIPTION_LENGTH).optional();

export const createGatewaySchema = z.object({
  name: z.string().regex(GATEWAY_NAME_PATTERN, 'Use up to 48 letters, numbers and single hyphens'),
  description: gatewayDescriptionSchema,
  roleArn: roleArnSchema,
  authorizer: newAuthorizerSchema,
  tags: tagsSchema.optional(),
});

/** Only what the user changed. No name: the emulator refuses a new one. */
export const updateGatewaySchema = z.object({
  /** Empty removes the description. */
  description: z.string().max(MAX_GATEWAY_DESCRIPTION_LENGTH).optional(),
  roleArn: roleArnSchema.optional(),
  authorizer: authorizerSchema.optional(),
  /** Null takes the policy engine away. */
  policyEngine: z
    .object({ arn: resourceArnSchema, mode: z.enum(POLICY_ENGINE_MODES) })
    .nullable()
    .optional(),
  /** The changed parts as the page was opened with them, as the gateway's route answers them. */
  loaded: z
    .object({
      authorizerType: z.string().nullable(),
      jwt: z.record(z.string(), z.unknown()).nullable(),
      policyEngine: z.object({ arn: z.string(), mode: z.string() }).nullable(),
    })
    .partial()
    .optional(),
});

const schemaTypeSchema = z.enum(['string', 'number', 'integer', 'boolean', 'array', 'object']);

const schemaDefinitionSchema: z.ZodType<SchemaDefinition> = z.lazy(() =>
  z.object({
    type: schemaTypeSchema,
    properties: z.record(z.string(), schemaDefinitionSchema).optional(),
    required: z.array(z.string()).optional(),
    items: schemaDefinitionSchema.optional(),
    description: z.string().optional(),
  }),
);

const toolDefinitionSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  inputSchema: schemaDefinitionSchema,
  outputSchema: schemaDefinitionSchema.optional(),
});

const lambdaArnSchema = z.string().regex(LAMBDA_ARN_PATTERN, 'Expected a Lambda function ARN');
const toolSchemaSchema = z.array(toolDefinitionSchema).min(1);
const mcpEndpointSchema = z.string().regex(MCP_ENDPOINT_PATTERN, 'Enter an https:// URL');

const targetConfigurationSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('LAMBDA'),
    lambdaArn: lambdaArnSchema,
    toolSchema: toolSchemaSchema,
  }),
  z.object({ type: z.literal('OPEN_API_SCHEMA'), schema: z.string().min(1) }),
  z.object({ type: z.literal('MCP_SERVER'), endpoint: mcpEndpointSchema }),
]);

/** One type per target: a save cannot turn a Lambda target into an MCP server. */
const targetConfigurationChangesSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('LAMBDA'),
    lambdaArn: lambdaArnSchema.optional(),
    toolSchema: toolSchemaSchema.optional(),
  }),
  z.object({ type: z.literal('OPEN_API_SCHEMA'), schema: z.string().min(1) }),
  z.object({ type: z.literal('MCP_SERVER'), endpoint: mcpEndpointSchema }),
]);

const outboundAuthSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('GATEWAY_IAM_ROLE') }),
  z.object({ type: z.literal('NONE') }),
  z.object({
    type: z.literal('OAUTH'),
    providerArn: providerArnSchema,
    scopes: valueListSchema.default([]),
  }),
  z.object({
    type: z.literal('API_KEY'),
    providerArn: providerArnSchema,
    location: z.enum(['HEADER', 'QUERY_PARAMETER']).default('HEADER'),
    parameterName: z.string().min(1).max(MAX_VALUE_LENGTH).optional(),
    prefix: z.string().min(1).max(MAX_VALUE_LENGTH).optional(),
  }),
]);

/** The outbound auth each target type takes, as the console offers it. */
const OUTBOUND_AUTH_BY_TARGET_TYPE: Record<string, readonly string[]> = {
  LAMBDA: ['GATEWAY_IAM_ROLE'],
  OPEN_API_SCHEMA: ['OAUTH', 'API_KEY'],
  MCP_SERVER: ['NONE', 'OAUTH'],
};

type OutboundAuth = z.infer<typeof outboundAuthSchema>;

/** The service takes an API key as an OAuth client, and the other way round. */
function hasFittingProvider(auth: OutboundAuth): boolean {
  if (auth.type === 'OAUTH') return OAUTH_PROVIDER_ARN_PATTERN.test(auth.providerArn);
  return auth.type !== 'API_KEY' || API_KEY_PROVIDER_ARN_PATTERN.test(auth.providerArn);
}

const PROVIDER_MISMATCH = {
  message: 'Expected the ARN of a credential provider of the chosen type',
  path: ['outboundAuth', 'providerArn'],
};

const targetNameSchema = z
  .string()
  .regex(TARGET_NAME_PATTERN, 'Use up to 100 letters, numbers and single hyphens');

export const createGatewayTargetSchema = z
  .object({
    name: targetNameSchema,
    description: gatewayDescriptionSchema,
    configuration: targetConfigurationSchema,
    outboundAuth: outboundAuthSchema,
  })
  .refine(
    (input) =>
      OUTBOUND_AUTH_BY_TARGET_TYPE[input.configuration.type]?.includes(input.outboundAuth.type),
    { message: 'This outbound auth does not fit the target type', path: ['outboundAuth'] },
  )
  .refine((input) => hasFittingProvider(input.outboundAuth), PROVIDER_MISMATCH);

/** Only what the user changed; `loaded` holds what the opened target called, and how. */
export const updateGatewayTargetSchema = z
  .object({
    name: targetNameSchema.optional(),
    /** Empty removes the description. */
    description: z.string().max(MAX_GATEWAY_DESCRIPTION_LENGTH).optional(),
    configuration: targetConfigurationChangesSchema.optional(),
    outboundAuth: outboundAuthSchema.optional(),
    loaded: z
      .object({
        configuration: z.record(z.string(), z.unknown()),
        outboundAuth: z.array(z.record(z.string(), z.unknown())),
      })
      .optional(),
  })
  .refine(({ outboundAuth: auth, loaded }) => {
    if (!auth || hasFittingProvider(auth)) return true;
    // One that is stored already does not block a change of the scopes
    return loaded?.outboundAuth.some(
      (stored) =>
        stored.type === auth.type &&
        'providerArn' in auth &&
        stored.providerArn === auth.providerArn,
    );
  }, PROVIDER_MISMATCH);

export const synchronizeSchema = z.object({ targetId: z.string().min(1) });

const bundleNameSchema = z
  .string()
  .regex(
    BUNDLE_NAME_PATTERN,
    'Start with a letter; use up to 100 letters, numbers and underscores',
  );

const commitMessageSchema = z.string().min(1).max(MAX_BUNDLE_TEXT_LENGTH);

function isJsonObject(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

const bundleComponentSchema = z.object({
  id: z.string().min(1).max(MAX_ARN_LENGTH),
  configuration: z.string().refine(isJsonObject, 'Enter the configuration as a JSON object'),
});

export const createConfigurationBundleSchema = z.object({
  name: bundleNameSchema,
  description: z.string().min(1).max(MAX_BUNDLE_TEXT_LENGTH).optional(),
  commitMessage: commitMessageSchema.optional(),
  components: z
    .array(bundleComponentSchema)
    .min(1)
    .refine((components) => new Set(components.map(({ id }) => id)).size === components.length, {
      message: 'Each component identifier can be used once',
    }),
  tags: tagsSchema.optional(),
});

/** Only what the user changed. The service has no way to remove a description. */
export const updateConfigurationBundleSchema = z.object({
  name: bundleNameSchema.optional(),
  description: z.string().min(1).max(MAX_BUNDLE_TEXT_LENGTH).optional(),
  commitMessage: commitMessageSchema,
  components: z
    .object({ set: z.array(bundleComponentSchema), remove: z.array(z.string().min(1)) })
    .optional(),
  loaded: z.object({ versionId: z.string().nullable() }).optional(),
});
