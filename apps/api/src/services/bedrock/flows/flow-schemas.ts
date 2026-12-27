import { z } from 'zod';
import { tagsSchema } from '../shared/bedrock-tags.js';
import { kmsKeyArnSchema } from '../shared/kms-key-arn.js';
import { flowDefinitionSchema } from './flow-definition-schema.js';

const MAX_DESCRIPTION_LENGTH = 200;
const NAME_PATTERN = /^([0-9a-zA-Z][_-]?){1,100}$/;
const ROLE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::[0-9]{12}:role\/.+$/;
const FLOW_ID_PATTERN = /^[0-9a-zA-Z]{10}$/;
const VERSION_PATTERN = /^[0-9]{1,5}$/;

const nameSchema = z.string().regex(NAME_PATTERN);
const descriptionSchema = z.string().max(MAX_DESCRIPTION_LENGTH);
const versionSchema = z.string().regex(VERSION_PATTERN);

export const flowVersionParamSchema = z.object({
  id: z.string().regex(FLOW_ID_PATTERN),
  version: versionSchema,
});

export const createFlowSchema = z.object({
  name: nameSchema,
  description: descriptionSchema.optional(),
  roleArn: z.string().regex(ROLE_ARN_PATTERN, 'Expected an IAM role ARN'),
  kmsKeyArn: kmsKeyArnSchema.optional(),
  definition: flowDefinitionSchema.optional(),
  tags: tagsSchema.optional(),
});

export const duplicateFlowSchema = z.object({ name: nameSchema });

/** A field that is left out stays as it is. */
export const updateFlowSchema = createFlowSchema
  .pick({ name: true, description: true, roleArn: true, definition: true })
  .partial()
  .extend({
    /** The definition that the flow builder was opened with; null for a flow without one. */
    loaded: z.object({ definition: z.json() }).optional(),
  });

/** Without a version, a new one is published for the alias. */
export const createFlowAliasSchema = z.object({
  name: nameSchema,
  description: descriptionSchema.optional(),
  version: versionSchema.optional(),
});

/** A field that is left out stays as it is. `version` null publishes a new version. */
export const updateFlowAliasSchema = z
  .object({
    name: nameSchema,
    description: descriptionSchema,
    version: versionSchema.nullable(),
    loaded: z.object({ version: z.string() }),
  })
  .partial();

export const runFlowSchema = z.object({ input: z.json() });

export type CreateFlowInput = z.infer<typeof createFlowSchema>;
export type UpdateFlowInput = z.infer<typeof updateFlowSchema>;
export type CreateFlowAliasInput = z.infer<typeof createFlowAliasSchema>;
export type UpdateFlowAliasInput = z.infer<typeof updateFlowAliasSchema>;
