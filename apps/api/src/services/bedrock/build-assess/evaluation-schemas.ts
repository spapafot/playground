import type { EvaluationTaskType } from '@aws-sdk/client-bedrock';
import { z } from 'zod';
import { tagsSchema } from '../shared/bedrock-tags.js';
import { retrievalSettingsSchema } from '../shared/retrieval-settings.js';

const EVALUATION_TASK_TYPES = [
  'Generation',
  'Summarization',
  'QuestionAndAnswer',
  'Classification',
] as const satisfies readonly EvaluationTaskType[];

const MAX_ARN_LENGTH = 2048;
const MAX_DESCRIPTION_LENGTH = 200;
const MAX_NAME_LENGTH = 63;
const MAX_DATASET_COUNT = 5;
const MAX_METRIC_COUNT = 25;
const MAX_CUSTOM_METRIC_COUNT = 10;
const MAX_CUSTOM_INSTRUCTIONS_LENGTH = 5000;
const MAX_RATING_COUNT = 10;
const MAX_RATING_TEXT_LENGTH = 100;
const MAX_DELETE_BATCH = 25;

// Bedrock's patterns for evaluation jobs
const JOB_NAME_PATTERN = /^[a-z0-9](-*[a-z0-9]){0,62}$/;
const NAME_PATTERN = /^[0-9a-zA-Z-_.]+$/;
const SOURCE_NAME_PATTERN = /^[a-zA-Z0-9]([a-zA-Z0-9._-]){0,255}$/;
const KNOWLEDGE_BASE_ID_PATTERN = /^[0-9a-zA-Z]{1,10}$/;
const S3_URI_PATTERN = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9](\/.*)?$/;
const ROLE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::([0-9]{12})?:role\/.+$/;
const KMS_KEY_ARN_PATTERN = /^arn:aws(-[^:]+)?:kms:[a-z0-9-]+:[0-9]{12}:(key|alias)\/.+$/;

const s3UriSchema = z.string().regex(S3_URI_PATTERN, 'Enter an S3 URI such as s3://bucket/prefix/');
const modelIdentifierSchema = z.string().min(1).max(MAX_ARN_LENGTH);
const nameSchema = z
  .string()
  .max(MAX_NAME_LENGTH)
  .regex(NAME_PATTERN, 'Use letters, numbers, hyphens, underscores and periods');
const sourceNameSchema = z
  .string()
  .regex(SOURCE_NAME_PATTERN, 'Use letters, numbers, hyphens, underscores and periods');

/** What is evaluated: a model, a knowledge base, or responses that the dataset already holds. */
const evaluationSourceSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('model'), modelIdentifier: modelIdentifierSchema }),
  z.object({ type: z.literal('ownModelResponses'), name: sourceNameSchema }),
  z.object({
    type: z.literal('knowledgeBase'),
    knowledgeBaseId: z.string().regex(KNOWLEDGE_BASE_ID_PATTERN, 'Expected a knowledge base ID'),
    /** Leave it out to evaluate the retrieval only. */
    responseModelIdentifier: modelIdentifierSchema.optional(),
    retrieval: retrievalSettingsSchema.default({}),
  }),
  z.object({
    type: z.literal('ownRagResponses'),
    name: sourceNameSchema,
    retrievalOnly: z.boolean(),
  }),
]);

export type EvaluationSource = z.infer<typeof evaluationSourceSchema>;

const customMetricSchema = z.object({
  name: nameSchema,
  instructions: z.string().min(1).max(MAX_CUSTOM_INSTRUCTIONS_LENGTH),
  ratingScale: z
    .array(
      z.object({
        definition: z.string().min(1).max(MAX_RATING_TEXT_LENGTH),
        value: z.union([z.string().min(1).max(MAX_RATING_TEXT_LENGTH), z.number()]),
      }),
    )
    .min(1)
    .max(MAX_RATING_COUNT)
    .optional(),
});

export const createEvaluationJobSchema = z.object({
  jobName: z
    .string()
    .regex(
      JOB_NAME_PATTERN,
      'Use up to 63 lowercase letters, numbers and hyphens; start and end with a letter or number',
    ),
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  source: evaluationSourceSchema,
  datasets: z
    .array(
      z.object({
        taskType: z.enum(EVALUATION_TASK_TYPES),
        name: nameSchema,
        /** A dataset of your own (.jsonl); left out for a built-in dataset. */
        s3Uri: s3UriSchema.optional(),
        metricNames: z.array(nameSchema).min(1).max(MAX_METRIC_COUNT),
      }),
    )
    .min(1)
    .max(MAX_DATASET_COUNT),
  /** Set for "LLM as a judge": this model scores the responses. */
  evaluatorModelIdentifier: modelIdentifierSchema.optional(),
  customMetrics: z
    .object({
      evaluatorModelIdentifier: modelIdentifierSchema,
      metrics: z.array(customMetricSchema).min(1).max(MAX_CUSTOM_METRIC_COUNT),
    })
    .optional(),
  outputS3Uri: s3UriSchema,
  kmsKeyArn: z.string().regex(KMS_KEY_ARN_PATTERN, 'Expected a KMS key ARN').optional(),
  roleArn: z.string().regex(ROLE_ARN_PATTERN, 'Expected an IAM role ARN'),
  tags: tagsSchema.optional(),
});

export type CreateEvaluationJobInput = z.infer<typeof createEvaluationJobSchema>;

export const listEvaluationJobsSchema = z.object({
  applicationType: z.enum(['ModelEvaluation', 'RagEvaluation']).default('ModelEvaluation'),
});

export const deleteEvaluationJobsSchema = z.object({
  jobArns: z
    .array(z.string().min(1).max(MAX_ARN_LENGTH).startsWith('arn:', 'Expected an ARN'))
    .min(1)
    .max(MAX_DELETE_BATCH),
});
