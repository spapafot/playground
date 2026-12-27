import type { FlowDefinition } from '@aws-sdk/client-bedrock-agent';
import { z } from 'zod';

const NAME_PATTERN = /^[a-zA-Z](_?[0-9a-zA-Z]){1,50}$/;
const DATA_TYPES = ['String', 'Number', 'Boolean', 'Object', 'Array'] as const;
const LOOP_INPUT_CATEGORIES = ['LoopCondition', 'ReturnValueToLoopStart', 'ExitLoop'] as const;

const nameSchema = z
  .string()
  .regex(
    NAME_PATTERN,
    'Expected 2 or more letters, digits and single underscores, starting with a letter',
  );
const dataTypeSchema = z.enum(DATA_TYPES);
const emptySchema = z.strictObject({});
/** Settings that Bedrock checks; their members differ per model and feature. */
const settingsSchema = z.record(z.string(), z.json());

const inputSchema = z.strictObject({
  name: nameSchema,
  type: dataTypeSchema,
  expression: z.string(),
  category: z.enum(LOOP_INPUT_CATEGORIES).optional(),
});
const outputSchema = z.strictObject({ name: nameSchema, type: dataTypeSchema });
const conditionSchema = z.strictObject({ name: nameSchema, expression: z.string().optional() });
const guardrailSchema = z.strictObject({
  guardrailIdentifier: z.string().optional(),
  guardrailVersion: z.string().optional(),
});
const s3ServiceSchema = z.strictObject({
  serviceConfiguration: z.strictObject({
    s3: z.strictObject({ bucketName: z.string() }).optional(),
  }),
});
const promptSchema = z.strictObject({
  sourceConfiguration: z.union([
    z.strictObject({ resource: z.strictObject({ promptArn: z.string() }) }),
    z.strictObject({
      inline: z.strictObject({
        templateType: z.enum(['TEXT', 'CHAT']),
        templateConfiguration: settingsSchema,
        modelId: z.string(),
        inferenceConfiguration: settingsSchema.optional(),
        additionalModelRequestFields: z.json().optional(),
      }),
    }),
  ]),
  guardrailConfiguration: guardrailSchema.optional(),
});
const knowledgeBaseSchema = z.strictObject({
  knowledgeBaseId: z.string(),
  modelId: z.string().optional(),
  guardrailConfiguration: guardrailSchema.optional(),
  numberOfResults: z.number().int().optional(),
  promptTemplate: settingsSchema.optional(),
  inferenceConfiguration: settingsSchema.optional(),
  rerankingConfiguration: settingsSchema.optional(),
  orchestrationConfiguration: settingsSchema.optional(),
});

const nodeConfigurationSchema = z
  .strictObject({
    input: emptySchema,
    output: emptySchema,
    iterator: emptySchema,
    collector: emptySchema,
    loopInput: emptySchema,
    condition: z.strictObject({ conditions: z.array(conditionSchema) }),
    prompt: promptSchema,
    knowledgeBase: knowledgeBaseSchema,
    lambdaFunction: z.strictObject({ lambdaArn: z.string() }),
    inlineCode: z.strictObject({ code: z.string(), language: z.string() }),
    agent: z.strictObject({ agentAliasArn: z.string() }),
    lex: z.strictObject({ botAliasArn: z.string(), localeId: z.string() }),
    storage: s3ServiceSchema,
    retrieval: s3ServiceSchema,
    loopController: z.strictObject({
      continueCondition: conditionSchema,
      maxIterations: z.number().int().optional(),
    }),
    loop: z.strictObject({
      get definition() {
        return definitionShape;
      },
    }),
  })
  .partial()
  .refine((configuration) => Object.keys(configuration).length === 1, {
    message: 'Expected the configuration of one node type',
  });

const nodeSchema = z.strictObject({
  name: nameSchema,
  type: z.string().min(1),
  configuration: nodeConfigurationSchema.optional(),
  inputs: z.array(inputSchema).optional(),
  outputs: z.array(outputSchema).optional(),
});

const connectionSchema = z.strictObject({
  name: nameSchema,
  type: z.enum(['Data', 'Conditional']),
  source: nameSchema,
  target: nameSchema,
  configuration: z
    .union([
      z.strictObject({
        data: z.strictObject({ sourceOutput: nameSchema, targetInput: nameSchema }),
      }),
      z.strictObject({ conditional: z.strictObject({ condition: nameSchema }) }),
    ])
    .optional(),
});

const definitionShape = z.strictObject({
  nodes: z.array(nodeSchema).optional(),
  connections: z.array(connectionSchema).optional(),
});

/**
 * Strict on purpose: the SDK leaves out members that it does not know, so a typing error in a
 * definition edited as JSON would get lost without a word. What the values mean is for Bedrock to
 * check, which explains each problem (ValidateFlowDefinition).
 */
export const flowDefinitionSchema = definitionShape.transform(
  (definition) => definition as FlowDefinition,
);
