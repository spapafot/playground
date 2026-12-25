import type {
  HttpParameters,
  InputTransformer,
  RetryPolicy,
  Target,
} from '@aws-sdk/client-eventbridge';
import { z } from 'zod';
import { MAX_ARN_LENGTH } from '../schemas.js';
import {
  ecsTaskSchema,
  type EcsTask,
  loadedEcsTaskSchema,
  toEcsParameters,
  toEcsTask,
} from '../targets/ecs-task.js';
import { isFifoQueueArn, type TargetKind, targetKindFromArn } from '../targets/target-kind.js';

const TARGET_ID_PATTERN = /^[\w.-]{1,64}$/;
const MAX_INPUT_LENGTH = 8192;
const MAX_INPUT_PATH_LENGTH = 256;
const MAX_INPUT_PATHS = 100;
const MAX_MESSAGE_GROUP_ID_LENGTH = 128;
const MAX_PARTITION_KEY_PATH_LENGTH = 256;
const MAX_HTTP_ENTRIES = 100;
const MAX_RETRY_ATTEMPTS = 185;
const MIN_EVENT_AGE_SECONDS = 60;
const MAX_EVENT_AGE_SECONDS = 86_400;

/** EventBridge calls these as a role. The others are reached through their resource policy. */
const KINDS_THAT_NEED_A_ROLE: readonly TargetKind[] = [
  'events',
  'api-destination',
  'states',
  'kinesis',
  'firehose',
  'ecs',
  'codebuild',
  'codepipeline',
  'glue',
  'ssm',
];

const arnSchema = z.string().max(MAX_ARN_LENGTH).startsWith('arn:', 'ARNs start with "arn:"');
const pathSchema = z
  .string()
  .max(MAX_INPUT_PATH_LENGTH)
  .startsWith('$', 'Paths start with "$", for example "$.detail"');

function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

/** What the target receives instead of the whole event. */
const targetInputSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('path'), path: pathSchema }),
  z.object({
    type: z.literal('constant'),
    text: z.string().max(MAX_INPUT_LENGTH).refine(isJson, 'A constant input must be valid JSON'),
  }),
  z.object({
    type: z.literal('transformer'),
    paths: z
      .record(z.string().min(1), pathSchema)
      .refine((paths) => Object.keys(paths).length <= MAX_INPUT_PATHS, 'Up to 100 input paths'),
    template: z.string().min(1).max(MAX_INPUT_LENGTH),
  }),
]);

const httpEntriesSchema = z
  .record(z.string().min(1), z.string())
  .refine((entries) => Object.keys(entries).length <= MAX_HTTP_ENTRIES, 'Up to 100 entries');

/** What a request to an API stage or an API destination carries. */
const targetHttpSchema = z.object({
  /** The values of the "*" parts of the path, in order. */
  pathParameters: z.array(z.string().min(1)),
  headers: httpEntriesSchema,
  queryStrings: httpEntriesSchema,
});

export const ruleTargetSchema = z
  .object({
    /** Kept when editing; generated for new targets. */
    id: z
      .string()
      .regex(TARGET_ID_PATTERN, 'Target IDs use 1 to 64 of A-Z, a-z, 0-9, ., - and _')
      .optional(),
    arn: arnSchema,
    roleArn: arnSchema.optional(),
    input: targetInputSchema.optional(),
    sqsMessageGroupId: z.string().min(1).max(MAX_MESSAGE_GROUP_ID_LENGTH).optional(),
    kinesisPartitionKeyPath: z.string().min(1).max(MAX_PARTITION_KEY_PATH_LENGTH).optional(),
    ecsTask: ecsTaskSchema.optional(),
    http: targetHttpSchema.optional(),
    maximumRetryAttempts: z.int().min(0).max(MAX_RETRY_ATTEMPTS).optional(),
    maximumEventAgeInSeconds: z
      .int()
      .min(MIN_EVENT_AGE_SECONDS)
      .max(MAX_EVENT_AGE_SECONDS)
      .optional(),
    deadLetterQueueArn: arnSchema.optional(),
  })
  .superRefine((target, context) => {
    const require = (isPresent: boolean, path: string, message: string): void => {
      if (!isPresent) context.addIssue({ code: 'custom', path: [path], message });
    };
    const kind = targetKindFromArn(target.arn);
    if (isFifoQueueArn(target.arn)) {
      const hasGroup = target.sqsMessageGroupId !== undefined;
      require(hasGroup, 'sqsMessageGroupId', 'FIFO queue targets need a message group ID');
    }
    if (kind === 'ecs') {
      require(target.ecsTask !== undefined, 'ecsTask', 'ECS targets need a task definition');
    }
    if (KINDS_THAT_NEED_A_ROLE.includes(kind)) {
      require(target.roleArn !== undefined, 'roleArn', 'This target needs an execution role ARN');
    }
  });

/** A target as the page was opened with it: the shape alone, as it is only compared. */
export const loadedRuleTargetSchema = z.object({
  id: z.string(),
  arn: z.string(),
  roleArn: z.string().optional(),
  input: z
    .discriminatedUnion('type', [
      z.object({ type: z.literal('path'), path: z.string() }),
      z.object({ type: z.literal('constant'), text: z.string() }),
      z.object({
        type: z.literal('transformer'),
        paths: z.record(z.string(), z.string()),
        template: z.string(),
      }),
    ])
    .optional(),
  sqsMessageGroupId: z.string().optional(),
  kinesisPartitionKeyPath: z.string().optional(),
  ecsTask: loadedEcsTaskSchema.optional(),
  http: z
    .object({
      pathParameters: z.array(z.string()),
      headers: z.record(z.string(), z.string()),
      queryStrings: z.record(z.string(), z.string()),
    })
    .optional(),
  maximumRetryAttempts: z.number().optional(),
  maximumEventAgeInSeconds: z.number().optional(),
  deadLetterQueueArn: z.string().optional(),
});

export type RuleTargetInput = z.infer<typeof ruleTargetSchema>;
export type RuleTargetWithId = RuleTargetInput & { id: string };
export type TargetInput = z.infer<typeof targetInputSchema>;
export type TargetHttp = z.infer<typeof targetHttpSchema>;

export interface RuleTarget {
  id: string;
  arn: string;
  kind: TargetKind;
  roleArn: string | null;
  /** Null when the target receives the whole event. */
  input: TargetInput | null;
  sqsMessageGroupId: string | null;
  kinesisPartitionKeyPath: string | null;
  ecsTask: EcsTask | null;
  http: TargetHttp | null;
  maximumRetryAttempts: number;
  maximumEventAgeInSeconds: number;
  deadLetterQueueArn: string | null;
}

function toTransformer({ InputPathsMap, InputTemplate }: InputTransformer): TargetInput {
  return { type: 'transformer', paths: InputPathsMap ?? {}, template: InputTemplate ?? '' };
}

function toTargetInput({ Input, InputPath, InputTransformer }: Target): TargetInput | null {
  if (InputTransformer) return toTransformer(InputTransformer);
  if (Input) return { type: 'constant', text: Input };
  return InputPath ? { type: 'path', path: InputPath } : null;
}

function toTargetHttp(parameters: HttpParameters | undefined): TargetHttp | null {
  if (!parameters) return null;
  return {
    pathParameters: parameters.PathParameterValues ?? [],
    headers: parameters.HeaderParameters ?? {},
    queryStrings: parameters.QueryStringParameters ?? {},
  };
}

export function toRuleTarget(target: Target): RuleTarget {
  const arn = target.Arn ?? '';
  return {
    id: target.Id ?? '',
    arn,
    kind: targetKindFromArn(arn),
    roleArn: target.RoleArn ?? null,
    input: toTargetInput(target),
    sqsMessageGroupId: target.SqsParameters?.MessageGroupId ?? null,
    kinesisPartitionKeyPath: target.KinesisParameters?.PartitionKeyPath ?? null,
    ecsTask: toEcsTask(target.EcsParameters),
    http: toTargetHttp(target.HttpParameters),
    maximumRetryAttempts: target.RetryPolicy?.MaximumRetryAttempts ?? MAX_RETRY_ATTEMPTS,
    maximumEventAgeInSeconds: target.RetryPolicy?.MaximumEventAgeInSeconds ?? MAX_EVENT_AGE_SECONDS,
    deadLetterQueueArn: target.DeadLetterConfig?.Arn ?? null,
  };
}

/** A stored target as an edit of it is sent, to compare the two. */
export function toTargetSettings(target: Target): RuleTargetWithId {
  const { id, arn, ...settings } = toRuleTarget(target);
  return {
    id,
    arn,
    roleArn: settings.roleArn ?? undefined,
    input: settings.input ?? undefined,
    sqsMessageGroupId: settings.sqsMessageGroupId ?? undefined,
    kinesisPartitionKeyPath: settings.kinesisPartitionKeyPath ?? undefined,
    ecsTask: settings.ecsTask ?? undefined,
    http: settings.http ?? undefined,
    maximumRetryAttempts: settings.maximumRetryAttempts,
    maximumEventAgeInSeconds: settings.maximumEventAgeInSeconds,
    deadLetterQueueArn: settings.deadLetterQueueArn ?? undefined,
  };
}

/** EventBridge refuses an empty map, so a request without any of the three has no parameters. */
function toHttpParameters(http: TargetHttp | undefined): HttpParameters | undefined {
  if (!http) return undefined;
  const { pathParameters, headers, queryStrings } = http;
  const entryCount =
    pathParameters.length + Object.keys(headers).length + Object.keys(queryStrings).length;
  if (entryCount === 0) return undefined;
  return {
    PathParameterValues: pathParameters,
    HeaderParameters: headers,
    QueryStringParameters: queryStrings,
  };
}

function toRetryPolicy(target: RuleTargetInput): RetryPolicy | undefined {
  const { maximumRetryAttempts, maximumEventAgeInSeconds } = target;
  if (maximumRetryAttempts === undefined && maximumEventAgeInSeconds === undefined)
    return undefined;
  return {
    MaximumRetryAttempts: maximumRetryAttempts ?? MAX_RETRY_ATTEMPTS,
    MaximumEventAgeInSeconds: maximumEventAgeInSeconds ?? MAX_EVENT_AGE_SECONDS,
  };
}

/** Every setting is present, undefined when it is not set, so a merge clears what was removed. */
export function toSdkTarget(target: RuleTargetWithId): Target {
  const { input } = target;
  return {
    Id: target.id,
    Arn: target.arn,
    RoleArn: target.roleArn,
    Input: input?.type === 'constant' ? input.text : undefined,
    InputPath: input?.type === 'path' ? input.path : undefined,
    InputTransformer:
      input?.type === 'transformer'
        ? { InputPathsMap: input.paths, InputTemplate: input.template }
        : undefined,
    SqsParameters: target.sqsMessageGroupId
      ? { MessageGroupId: target.sqsMessageGroupId }
      : undefined,
    KinesisParameters: target.kinesisPartitionKeyPath
      ? { PartitionKeyPath: target.kinesisPartitionKeyPath }
      : undefined,
    EcsParameters: target.ecsTask && toEcsParameters(target.ecsTask),
    HttpParameters: toHttpParameters(target.http),
    RetryPolicy: toRetryPolicy(target),
    DeadLetterConfig: target.deadLetterQueueArn ? { Arn: target.deadLetterQueueArn } : undefined,
  };
}
