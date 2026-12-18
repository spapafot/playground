import type { Target } from '@aws-sdk/client-scheduler';
import { z } from 'zod';
import { isJsonObject, MAX_ARN_LENGTH } from '../schemas.js';
import { ecsTaskSchema, type EcsTask, toEcsParameters, toEcsTask } from '../targets/ecs-task.js';
import { isFifoQueueArn, type TargetKind, targetKindFromArn } from '../targets/target-kind.js';

const MAX_INPUT_LENGTH = 262_144;
const MAX_GROUP_ID_LENGTH = 128;
const MAX_PARTITION_KEY_LENGTH = 256;
const MAX_SOURCE_LENGTH = 256;
const MAX_DETAIL_TYPE_LENGTH = 128;
const MAX_RETRY_ATTEMPTS = 185;
const MIN_EVENT_AGE_SECONDS = 60;
const MAX_EVENT_AGE_SECONDS = 86_400;

const arnSchema = z.string().max(MAX_ARN_LENGTH).startsWith('arn:', 'ARNs start with "arn:"');

export const scheduleTargetSchema = z
  .object({
    arn: arnSchema,
    roleArn: arnSchema,
    input: z.string().max(MAX_INPUT_LENGTH).optional(),
    sqsMessageGroupId: z.string().min(1).max(MAX_GROUP_ID_LENGTH).optional(),
    kinesisPartitionKey: z.string().min(1).max(MAX_PARTITION_KEY_LENGTH).optional(),
    event: z
      .object({
        source: z.string().min(1).max(MAX_SOURCE_LENGTH),
        detailType: z.string().min(1).max(MAX_DETAIL_TYPE_LENGTH),
      })
      .optional(),
    ecsTask: ecsTaskSchema.optional(),
    maximumRetryAttempts: z.int().min(0).max(MAX_RETRY_ATTEMPTS),
    maximumEventAgeInSeconds: z.int().min(MIN_EVENT_AGE_SECONDS).max(MAX_EVENT_AGE_SECONDS),
    deadLetterQueueArn: arnSchema.optional(),
  })
  .superRefine((target, context) => {
    const require = (isPresent: boolean, path: string, message: string): void => {
      if (!isPresent) context.addIssue({ code: 'custom', path: [path], message });
    };
    const kind = targetKindFromArn(target.arn);
    if (isFifoQueueArn(target.arn)) {
      require(target.sqsMessageGroupId !==
        undefined, 'sqsMessageGroupId', 'FIFO queue targets need a message group ID');
    }
    if (kind === 'kinesis') {
      require(target.kinesisPartitionKey !==
        undefined, 'kinesisPartitionKey', 'Kinesis targets need a partition key');
    }
    if (kind === 'ecs') {
      require(target.ecsTask !== undefined, 'ecsTask', 'ECS targets need a task definition');
    }
    if (kind === 'events') {
      require(target.event !==
        undefined, 'event', 'Event bus targets need a source and a detail type');
      require(target.input !== undefined &&
        isJsonObject(target.input), 'input', 'The event detail must be a JSON object');
    }
  });

export type ScheduleTargetInput = z.infer<typeof scheduleTargetSchema>;

export interface ScheduleTarget {
  arn: string;
  kind: TargetKind;
  roleArn: string;
  input: string | null;
  sqsMessageGroupId: string | null;
  kinesisPartitionKey: string | null;
  event: { source: string; detailType: string } | null;
  ecsTask: EcsTask | null;
  maximumRetryAttempts: number;
  maximumEventAgeInSeconds: number;
  deadLetterQueueArn: string | null;
}

export function toScheduleTarget(target: Target | undefined): ScheduleTarget {
  const arn = target?.Arn ?? '';
  const event = target?.EventBridgeParameters;
  return {
    arn,
    kind: targetKindFromArn(arn),
    roleArn: target?.RoleArn ?? '',
    input: target?.Input ?? null,
    sqsMessageGroupId: target?.SqsParameters?.MessageGroupId ?? null,
    kinesisPartitionKey: target?.KinesisParameters?.PartitionKey ?? null,
    event: event ? { source: event.Source ?? '', detailType: event.DetailType ?? '' } : null,
    ecsTask: toEcsTask(target?.EcsParameters),
    maximumRetryAttempts: target?.RetryPolicy?.MaximumRetryAttempts ?? MAX_RETRY_ATTEMPTS,
    maximumEventAgeInSeconds:
      target?.RetryPolicy?.MaximumEventAgeInSeconds ?? MAX_EVENT_AGE_SECONDS,
    deadLetterQueueArn: target?.DeadLetterConfig?.Arn ?? null,
  };
}

/** Each service takes its own parameters and refuses those of the others. */
function serviceParameters(target: ScheduleTargetInput): Partial<Target> {
  const kind = targetKindFromArn(target.arn);
  if (kind === 'sqs' && target.sqsMessageGroupId) {
    return { SqsParameters: { MessageGroupId: target.sqsMessageGroupId } };
  }
  if (kind === 'kinesis')
    return { KinesisParameters: { PartitionKey: target.kinesisPartitionKey } };
  if (kind === 'ecs' && target.ecsTask) return { EcsParameters: toEcsParameters(target.ecsTask) };
  if (kind === 'events' && target.event) {
    return {
      EventBridgeParameters: { Source: target.event.source, DetailType: target.event.detailType },
    };
  }
  return {};
}

export function toSdkScheduleTarget(target: ScheduleTargetInput): Target {
  return {
    Arn: target.arn,
    RoleArn: target.roleArn,
    Input: target.input || undefined,
    RetryPolicy: {
      MaximumRetryAttempts: target.maximumRetryAttempts,
      MaximumEventAgeInSeconds: target.maximumEventAgeInSeconds,
    },
    DeadLetterConfig: target.deadLetterQueueArn ? { Arn: target.deadLetterQueueArn } : undefined,
    ...serviceParameters(target),
  };
}
