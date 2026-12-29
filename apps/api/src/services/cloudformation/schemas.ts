import { z } from 'zod';
import { isReservedTagKey, RESERVED_TAG_PREFIX } from '../shared/tags.js';
import { MAX_TEMPLATE_BODY_BYTES } from './template-source.js';

const MAX_NAME_LENGTH = 128;
const NAME_PATTERN = /^[a-zA-Z][-a-zA-Z0-9]*$/;
const TOKEN_PATTERN = /^[a-zA-Z0-9][-a-zA-Z0-9]*$/;
const MAX_TOKEN_LENGTH = 128;
const MAX_URL_LENGTH = 5120;
const MAX_PARAMETERS = 200;
const MAX_PARAMETER_VALUE_LENGTH = 4096;
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_NOTIFICATION_ARNS = 5;
const MAX_ROLLBACK_TRIGGERS = 5;
const MAX_MONITORING_MINUTES = 180;
const MAX_STACK_POLICY_LENGTH = 16_384;
const MAX_DESCRIPTION_LENGTH = 1024;
const MAX_ARN_LENGTH = 2048;

const CAPABILITIES = ['CAPABILITY_IAM', 'CAPABILITY_NAMED_IAM', 'CAPABILITY_AUTO_EXPAND'] as const;

const nameSchema = z
  .string()
  .max(MAX_NAME_LENGTH)
  .regex(NAME_PATTERN, 'Use letters, numbers and hyphens, and begin with a letter');

const tokenSchema = z.string().max(MAX_TOKEN_LENGTH).regex(TOKEN_PATTERN);

const templateBodySchema = z.object({
  kind: z.literal('body'),
  body: z
    .string()
    .min(1)
    .refine((body) => Buffer.byteLength(body) <= MAX_TEMPLATE_BODY_BYTES, {
      message: `A template of more than ${MAX_TEMPLATE_BODY_BYTES} bytes has to be in Amazon S3`,
    }),
});
const templateUrlSchema = z.object({
  kind: z.literal('url'),
  url: z.string().min(1).max(MAX_URL_LENGTH),
});
const newTemplateSchema = z.discriminatedUnion('kind', [templateBodySchema, templateUrlSchema]);
const changedTemplateSchema = z.discriminatedUnion('kind', [
  templateBodySchema,
  templateUrlSchema,
  z.object({ kind: z.literal('previous') }),
]);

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
    message: `A stack has at most ${MAX_TAGS} tags`,
  });

const settingsShape = {
  parameters: z
    .array(
      z.object({
        key: z.string().min(1),
        value: z.string().max(MAX_PARAMETER_VALUE_LENGTH).optional(),
      }),
    )
    .max(MAX_PARAMETERS),
  tags: tagsSchema,
  capabilities: z.array(z.enum(CAPABILITIES)),
  roleArn: z.string().min(1).max(MAX_ARN_LENGTH).optional(),
  notificationArns: z.array(z.string().min(1).max(MAX_ARN_LENGTH)).max(MAX_NOTIFICATION_ARNS),
  rollbackConfiguration: z.object({
    monitoringTimeInMinutes: z.number().int().min(0).max(MAX_MONITORING_MINUTES).nullable(),
    triggers: z
      .array(z.object({ arn: z.string().min(1).max(MAX_ARN_LENGTH), type: z.string().min(1) }))
      .max(MAX_ROLLBACK_TRIGGERS),
  }),
  disableRollback: z.boolean(),
  clientRequestToken: tokenSchema,
};

const stackPolicySchema = z.string().min(1).max(MAX_STACK_POLICY_LENGTH).optional();

const loadedSchema = z.object({ status: z.string(), updatedTime: z.string().nullable() });

export const createStackSchema = z.object({
  name: nameSchema,
  template: newTemplateSchema,
  ...settingsShape,
  retainExceptOnCreate: z.boolean(),
  stackPolicy: stackPolicySchema,
  timeoutInMinutes: z.number().int().min(1).optional(),
  terminationProtection: z.boolean(),
});

export const updateStackSchema = z.object({
  template: changedTemplateSchema,
  ...settingsShape,
  retainExceptOnCreate: z.boolean(),
  stackPolicy: stackPolicySchema,
  loaded: loadedSchema.extend({ stackPolicy: z.string().nullable().optional() }),
});

export const deleteStackSchema = z
  .object({
    retainResources: z.array(z.string().min(1)).min(1).optional(),
    force: z.boolean().optional(),
    clientRequestToken: tokenSchema,
  })
  .refine((input) => !(input.force && input.retainResources), {
    message: 'Keep resources or force the deletion, not both',
  });

export const terminationProtectionSchema = z.object({ enabled: z.boolean() });

export const operationSchema = z.object({ clientRequestToken: tokenSchema });

export const continueRollbackSchema = z.object({
  resourcesToSkip: z.array(z.string().min(1)),
  clientRequestToken: tokenSchema,
});

const changeSetShape = {
  name: nameSchema,
  description: z.string().min(1).max(MAX_DESCRIPTION_LENGTH).optional(),
  includeNestedStacks: z.boolean(),
  ...settingsShape,
};

export const createChangeSetSchema = z.object({
  template: changedTemplateSchema,
  ...changeSetShape,
  loaded: loadedSchema,
});

/** For a stack that does not exist yet. */
export const createStackChangeSetSchema = z.object({
  stackName: nameSchema,
  template: newTemplateSchema,
  ...changeSetShape,
});

export const executeChangeSetSchema = z.object({
  retainExceptOnCreate: z.boolean(),
  clientRequestToken: tokenSchema,
  loaded: loadedSchema,
});

/** `resourceType` leaves only the stacks that hold a resource of this type. */
export const stacksQuerySchema = z.object({
  resourceType: z
    .string()
    .regex(/^\w+(::\w+){1,3}$/)
    .optional(),
});

export const templateQuerySchema = z.object({
  stage: z.enum(['Original', 'Processed']).default('Original'),
});

export const templateSummarySchema = z.object({
  template: z.discriminatedUnion('kind', [
    templateBodySchema,
    templateUrlSchema,
    z.object({ kind: z.literal('stack'), stackId: z.string().min(1) }),
  ]),
});

export const storeTemplateSchema = z.object({
  fileName: z.string().max(MAX_DESCRIPTION_LENGTH),
  body: z.string().min(1),
});
