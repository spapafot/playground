import {
  AutomatedReasoningPolicyBuildDocumentContentType,
  GuardrailContentFiltersTierName,
  GuardrailContentFilterType,
  GuardrailFilterStrength,
  GuardrailPiiEntityType,
  GuardrailSensitiveInformationAction,
} from '@aws-sdk/client-bedrock';
import { z } from 'zod';
import { tagsSchema } from '../shared/bedrock-tags.js';
import { kmsKeyArnSchema } from '../shared/kms-key-arn.js';

// Bedrock's own limits (CreateGuardrail and CreateAutomatedReasoningPolicy)
const MAX_GUARDRAIL_NAME_LENGTH = 50;
const MAX_GUARDRAIL_DESCRIPTION_LENGTH = 200;
const MAX_MESSAGING_LENGTH = 500;
const MAX_TOPIC_COUNT = 30;
const MAX_TOPIC_NAME_LENGTH = 100;
/** The limit of the Standard tier. Bedrock itself refuses more than 200 in the Classic tier. */
const MAX_TOPIC_DEFINITION_LENGTH = 1000;
const MAX_TOPIC_EXAMPLES = 5;
const MAX_TOPIC_EXAMPLE_LENGTH = 100;
const MAX_WORD_COUNT = 10_000;
const MAX_WORD_LENGTH = 100;
const MAX_REGEX_COUNT = 10;
const MAX_REGEX_NAME_LENGTH = 100;
const MAX_REGEX_PATTERN_LENGTH = 500;
const MAX_REGEX_DESCRIPTION_LENGTH = 1000;
const MAX_GROUNDING_THRESHOLD = 0.99;
const MAX_REASONING_POLICIES = 2;
const MAX_TEST_TEXT_LENGTH = 100_000;
const MAX_POLICY_NAME_LENGTH = 256;
const MAX_POLICY_DESCRIPTION_LENGTH = 1024;
const MAX_DOCUMENT_NAME_LENGTH = 255;
const MAX_DOCUMENT_DESCRIPTION_LENGTH = 4000;
const MAX_DOCUMENT_BYTES = 5_000_000;

const GUARDRAIL_NAME_PATTERN = /^[0-9a-zA-Z-_]+$/;
const TOPIC_NAME_PATTERN = /^[0-9a-zA-Z-_ !?.]+$/;
const POLICY_NAME_PATTERN = /^[0-9a-zA-Z-_ ]+$/;
const RULE_ID_PATTERN = /^[A-Z][0-9A-Z]{11}$/;
const DEFINITION_HASH_PATTERN = /^[0-9a-z]{128}$/;
const POLICY_ARN_PATTERN =
  /^arn:aws(-[^:]+)?:bedrock:[a-z0-9-]{1,20}:[0-9]{12}:automated-reasoning-policy\/[a-z0-9]{12}(:([1-9][0-9]{0,11}))?$/;
/** DRAFT or a version number, as ApplyGuardrail and GetGuardrail take it. */
export const GUARDRAIL_VERSION_PATTERN = /^(DRAFT|[1-9][0-9]{0,7})$/;
/** The identifier of a guardrail profile (CreateGuardrail), an ID or an ARN. */
const GUARDRAIL_PROFILE_PATTERN =
  /^([a-z0-9-]+[.]guardrail[.]v[0-9:]+|arn:aws(-[^:]+)?:bedrock:[a-z0-9-]{1,20}:[0-9]{12}:guardrail-profile\/[a-z0-9-]+[.]guardrail[.]v[0-9:]+)$/;
const NUMBERED_VERSION_PATTERN = /^[1-9][0-9]{0,7}$/;

function values<Enum extends Record<string, string>>(enumObject: Enum) {
  return Object.values(enumObject) as [Enum[keyof Enum], ...Array<Enum[keyof Enum]>];
}

function isUnique(items: readonly string[]): boolean {
  return new Set(items).size === items.length;
}

const strengthSchema = z.enum(values(GuardrailFilterStrength));
const sensitiveActionSchema = z.enum(values(GuardrailSensitiveInformationAction));

const contentFilterSchema = z
  .object({
    type: z.enum(values(GuardrailContentFilterType)),
    inputStrength: strengthSchema,
    outputStrength: strengthSchema,
  })
  .refine((filter) => filter.type !== 'PROMPT_ATTACK' || filter.outputStrength === 'NONE', {
    message: 'The prompt attack filter applies to prompts only; its output strength must be NONE',
  });

const deniedTopicSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(MAX_TOPIC_NAME_LENGTH)
    .regex(TOPIC_NAME_PATTERN, 'Use letters, numbers, spaces and - _ ! ? .'),
  definition: z.string().min(1).max(MAX_TOPIC_DEFINITION_LENGTH),
  examples: z
    .array(z.string().min(1).max(MAX_TOPIC_EXAMPLE_LENGTH))
    .max(MAX_TOPIC_EXAMPLES)
    .optional(),
});

const piiEntitySchema = z.object({
  type: z.enum(values(GuardrailPiiEntityType)),
  action: sensitiveActionSchema,
});

const regexSchema = z.object({
  name: z.string().min(1).max(MAX_REGEX_NAME_LENGTH),
  pattern: z.string().min(1).max(MAX_REGEX_PATTERN_LENGTH),
  action: sensitiveActionSchema,
  description: z.string().max(MAX_REGEX_DESCRIPTION_LENGTH).optional(),
});

const thresholdSchema = z.number().min(0).max(MAX_GROUNDING_THRESHOLD);

const contextualGroundingSchema = z.object({
  groundingThreshold: thresholdSchema.optional(),
  relevanceThreshold: thresholdSchema.optional(),
});

const automatedReasoningSchema = z.object({
  policyArns: z
    .array(z.string().regex(POLICY_ARN_PATTERN, 'Expected an Automated Reasoning policy ARN'))
    .min(1)
    .max(MAX_REASONING_POLICIES),
  confidenceThreshold: z.number().min(0).max(1).optional(),
});

const tierSchema = z.enum(values(GuardrailContentFiltersTierName));

const tiersSchema = z.object({
  guardrailProfileId: z
    .string()
    .regex(GUARDRAIL_PROFILE_PATTERN, 'Expected a guardrail profile ID or ARN')
    .nullable(),
  contentFilters: tierSchema,
  deniedTopics: tierSchema,
  contextualGrounding: tierSchema,
});

const guardrailConfigShape = {
  name: z
    .string()
    .max(MAX_GUARDRAIL_NAME_LENGTH)
    .regex(GUARDRAIL_NAME_PATTERN, 'Use letters, numbers, _ and -'),
  description: z.string().max(MAX_GUARDRAIL_DESCRIPTION_LENGTH).optional(),
  blockedInputMessaging: z.string().min(1).max(MAX_MESSAGING_LENGTH),
  blockedOutputsMessaging: z.string().min(1).max(MAX_MESSAGING_LENGTH),
  contentFilters: z
    .array(contentFilterSchema)
    .refine((filters) => isUnique(filters.map((filter) => filter.type)), {
      message: 'Each content filter category can appear once',
    })
    .optional(),
  deniedTopics: z
    .array(deniedTopicSchema)
    .max(MAX_TOPIC_COUNT)
    .refine((topics) => isUnique(topics.map((topic) => topic.name)), {
      message: 'Denied topic names must be unique',
    })
    .optional(),
  words: z.array(z.string().min(1).max(MAX_WORD_LENGTH)).max(MAX_WORD_COUNT).optional(),
  profanityFilter: z.boolean().optional(),
  piiEntities: z
    .array(piiEntitySchema)
    .refine((entities) => isUnique(entities.map((entity) => entity.type)), {
      message: 'Each PII type can appear once',
    })
    .optional(),
  regexes: z.array(regexSchema).max(MAX_REGEX_COUNT).optional(),
  contextualGrounding: contextualGroundingSchema.optional(),
  automatedReasoning: automatedReasoningSchema.optional(),
  tiers: tiersSchema.optional(),
  kmsKeyArn: kmsKeyArnSchema.optional(),
};

/** The parts of a guardrail as GET /guardrails/:id answers them. */
const loadedGuardrailPartsSchema = z
  .object({
    contentFilters: z.array(
      z.object({ type: z.string(), inputStrength: z.string(), outputStrength: z.string() }),
    ),
    deniedTopics: z.array(
      z.object({ name: z.string(), definition: z.string(), examples: z.array(z.string()) }),
    ),
    words: z.array(z.string()),
    piiEntities: z.array(z.object({ type: z.string(), action: z.string() })),
    regexes: z.array(
      z.object({
        name: z.string(),
        pattern: z.string(),
        action: z.string(),
        description: z.string().nullable(),
      }),
    ),
    contextualGrounding: z
      .object({
        groundingThreshold: z.number().nullable(),
        relevanceThreshold: z.number().nullable(),
      })
      .nullable(),
    automatedReasoning: z
      .object({ policyArns: z.array(z.string()), confidenceThreshold: z.number().nullable() })
      .nullable(),
    tiers: z.object({
      guardrailProfileId: z.string().nullable(),
      contentFilters: z.string(),
      deniedTopics: z.string(),
      contextualGrounding: z.string(),
    }),
    kmsKeyArn: z.string().nullable(),
  })
  .partial();

/** The name an entry was stored under, for one that the form renamed. */
const storedNameShape = { storedName: z.string().min(1).optional() };

const storedThresholdSchema = z.number().min(0).optional();

/**
 * A field that is left out stays as it is. Null turns a check off. A changed list goes back with
 * the entries that did not change, and Bedrock may hold what a new guardrail is refused here: the
 * same entry twice, more entries or a higher threshold.
 */
export const updateGuardrailSchema = z
  .object({
    ...guardrailConfigShape,
    deniedTopics: z.array(deniedTopicSchema.extend(storedNameShape)),
    piiEntities: z.array(piiEntitySchema),
    regexes: z.array(regexSchema.extend(storedNameShape)),
    contextualGrounding: z
      .object({
        groundingThreshold: storedThresholdSchema,
        relevanceThreshold: storedThresholdSchema,
      })
      .nullable(),
    automatedReasoning: automatedReasoningSchema.nullable(),
    kmsKeyArn: kmsKeyArnSchema.nullable(),
    loaded: loadedGuardrailPartsSchema,
  })
  .partial();

export const createGuardrailSchema = z.object({
  ...guardrailConfigShape,
  tiers: tiersSchema
    .refine(
      ({ guardrailProfileId, ...policyTiers }) =>
        guardrailProfileId !== null || !Object.values(policyTiers).includes('STANDARD'),
      { message: 'The Standard tier needs a guardrail profile (Cross-Region inference)' },
    )
    .optional(),
  tags: tagsSchema.optional(),
});

export const guardrailVersionQuerySchema = z.object({
  version: z
    .string()
    .regex(GUARDRAIL_VERSION_PATTERN, 'Expected DRAFT or a version number')
    .optional(),
});

export const guardrailVersionParamSchema = z.object({
  id: z.string().min(1),
  version: z.string().regex(NUMBERED_VERSION_PATTERN, 'Expected a version number such as 1'),
});

export const createGuardrailVersionSchema = z.object({
  description: z.string().max(MAX_GUARDRAIL_DESCRIPTION_LENGTH).optional(),
});

const testTextSchema = z.string().min(1).max(MAX_TEST_TEXT_LENGTH);

export const applyGuardrailSchema = z.object({
  source: z.enum(['INPUT', 'OUTPUT']),
  version: z.string().regex(GUARDRAIL_VERSION_PATTERN, 'Expected DRAFT or a version number'),
  text: testTextSchema,
  groundingSource: testTextSchema.optional(),
  query: testTextSchema.optional(),
});

const policyNameSchema = z
  .string()
  .min(1)
  .max(MAX_POLICY_NAME_LENGTH)
  .regex(POLICY_NAME_PATTERN, 'Use letters, numbers, spaces, _ and -');

const policyDescriptionSchema = z.string().max(MAX_POLICY_DESCRIPTION_LENGTH).optional();

/**
 * A policy definition as ExportAutomatedReasoningPolicyVersion writes it. An unknown key is refused:
 * left out, a misspelled one would take its text with it.
 */
const policyDefinitionSchema = z.strictObject({
  version: z.string().optional(),
  types: z
    .array(
      z.strictObject({
        name: z.string().min(1),
        description: z.string().optional(),
        values: z.array(
          z.strictObject({ value: z.string().min(1), description: z.string().optional() }),
        ),
      }),
    )
    .optional(),
  variables: z
    .array(
      z.strictObject({ name: z.string().min(1), type: z.string().min(1), description: z.string() }),
    )
    .optional(),
  rules: z
    .array(
      z.strictObject({
        id: z
          .string()
          .regex(
            RULE_ID_PATTERN,
            'Rule ids are 12 characters, A-Z and 0-9, starting with a letter',
          ),
        expression: z.string().min(1),
        alternateExpression: z.string().optional(),
      }),
    )
    .optional(),
});

export const createPolicySchema = z.object({
  name: policyNameSchema,
  description: policyDescriptionSchema,
  policyDefinition: policyDefinitionSchema.optional(),
  kmsKeyArn: kmsKeyArnSchema.optional(),
  tags: tagsSchema.optional(),
});

/** A field that is left out stays as it is. */
export const updatePolicySchema = z
  .object({ name: policyNameSchema, description: policyDescriptionSchema })
  .partial();

export const updatePolicyDefinitionSchema = z.object({
  definition: policyDefinitionSchema,
  loaded: z.json().optional(),
});

export const deletePolicyQuerySchema = z.object({
  force: z.enum(['true', 'false']).optional(),
});

const policyDocumentSchema = z.object({
  name: z.string().min(1).max(MAX_DOCUMENT_NAME_LENGTH),
  contentType: z.enum(values(AutomatedReasoningPolicyBuildDocumentContentType)),
  contentBase64: z
    .base64()
    .min(1, 'The document is empty')
    .refine(
      (content) => Buffer.byteLength(content, 'base64') <= MAX_DOCUMENT_BYTES,
      'The document can have up to 5,000,000 bytes',
    ),
  description: z.string().max(MAX_DOCUMENT_DESCRIPTION_LENGTH).optional(),
});

export const startBuildWorkflowSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('INGEST_CONTENT'), document: policyDocumentSchema }),
  z.object({ type: z.enum(['IMPORT_POLICY', 'GENERATE_POLICY_SCENARIOS']) }),
]);

export const deleteBuildWorkflowQuerySchema = z.object({ updatedAt: z.iso.datetime() });

export const createPolicyVersionSchema = z.object({
  definitionHash: z.string().regex(DEFINITION_HASH_PATTERN, 'Expected the policy definition hash'),
});
