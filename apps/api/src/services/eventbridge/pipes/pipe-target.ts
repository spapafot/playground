import type { PipeTargetParameters } from '@aws-sdk/client-pipes';
import { z } from 'zod';
import { MAX_ARN_LENGTH } from '../schemas.js';
import { isFifoQueueArn, targetKindFromArn } from '../targets/target-kind.js';

const MAX_TEMPLATE_LENGTH = 8192;
/** These settings take a fixed text, or a JSON path such as $.body.id that reads the event. */
const MAX_PATH_LENGTH = 256;

const arnSchema = z.string().max(MAX_ARN_LENGTH).startsWith('arn:', 'ARNs start with "arn:"');
const textOrPathSchema = z.string().min(1).max(MAX_PATH_LENGTH);

export const pipeEnrichmentSchema = z.object({
  arn: arnSchema,
  inputTemplate: z.string().max(MAX_TEMPLATE_LENGTH).optional(),
});

export const pipeTargetSchema = z
  .object({
    arn: arnSchema,
    inputTemplate: z.string().max(MAX_TEMPLATE_LENGTH).optional(),
    /** For Lambda functions and state machines. */
    waitsForResponse: z.boolean().optional(),
    sqsMessageGroupId: textOrPathSchema.optional(),
    sqsMessageDeduplicationId: textOrPathSchema.optional(),
    kinesisPartitionKey: textOrPathSchema.optional(),
    event: z
      .object({
        source: textOrPathSchema.optional(),
        detailType: textOrPathSchema.optional(),
      })
      .optional(),
  })
  .superRefine((target, context) => {
    if (isFifoQueueArn(target.arn) && !target.sqsMessageGroupId) {
      context.addIssue({
        code: 'custom',
        path: ['sqsMessageGroupId'],
        message: 'FIFO queue targets need a message group ID',
      });
    }
    if (targetKindFromArn(target.arn) === 'kinesis' && !target.kinesisPartitionKey) {
      context.addIssue({
        code: 'custom',
        path: ['kinesisPartitionKey'],
        message: 'Kinesis targets need a partition key',
      });
    }
  });

/** The target that a page was opened with. It is only compared, so nothing is refused. */
export const loadedPipeTargetSchema = z.object({
  arn: z.string(),
  inputTemplate: z.string().optional(),
  waitsForResponse: z.boolean().optional(),
  sqsMessageGroupId: z.string().optional(),
  sqsMessageDeduplicationId: z.string().optional(),
  kinesisPartitionKey: z.string().optional(),
  event: z.object({ source: z.string().optional(), detailType: z.string().optional() }).optional(),
});

export type PipeEnrichmentInput = z.infer<typeof pipeEnrichmentSchema>;
export type PipeTargetInput = z.infer<typeof pipeTargetSchema>;

export interface PipeTargetSettings {
  inputTemplate: string | null;
  waitsForResponse: boolean;
  sqsMessageGroupId: string | null;
  sqsMessageDeduplicationId: string | null;
  kinesisPartitionKey: string | null;
  event: { source: string | null; detailType: string | null };
}

export function toPipeTargetSettings(
  parameters: PipeTargetParameters | undefined,
): PipeTargetSettings {
  const invocationType =
    parameters?.LambdaFunctionParameters?.InvocationType ??
    parameters?.StepFunctionStateMachineParameters?.InvocationType;
  const event = parameters?.EventBridgeEventBusParameters;
  return {
    inputTemplate: parameters?.InputTemplate || null,
    waitsForResponse: invocationType === 'REQUEST_RESPONSE',
    sqsMessageGroupId: parameters?.SqsQueueParameters?.MessageGroupId ?? null,
    sqsMessageDeduplicationId: parameters?.SqsQueueParameters?.MessageDeduplicationId ?? null,
    kinesisPartitionKey: parameters?.KinesisStreamParameters?.PartitionKey ?? null,
    event: { source: event?.Source ?? null, detailType: event?.DetailType ?? null },
  };
}

/** Each kind of target takes its own parameters and refuses those of the others. */
function kindParameters(
  target: PipeTargetInput,
  current: PipeTargetParameters | undefined,
): PipeTargetParameters {
  const InvocationType = target.waitsForResponse ? 'REQUEST_RESPONSE' : 'FIRE_AND_FORGET';
  switch (targetKindFromArn(target.arn)) {
    case 'lambda':
      return { LambdaFunctionParameters: { InvocationType } };
    case 'states':
      return { StepFunctionStateMachineParameters: { InvocationType } };
    case 'kinesis':
      return { KinesisStreamParameters: { PartitionKey: target.kinesisPartitionKey } };
    case 'sqs':
      return target.sqsMessageGroupId || target.sqsMessageDeduplicationId
        ? {
            SqsQueueParameters: {
              MessageGroupId: target.sqsMessageGroupId,
              MessageDeduplicationId: target.sqsMessageDeduplicationId,
            },
          }
        : {};
    case 'events':
      return {
        EventBridgeEventBusParameters: {
          ...current?.EventBridgeEventBusParameters,
          Source: target.event?.source,
          DetailType: target.event?.detailType,
        },
      };
    case 'sns':
      return {};
    default:
      // A target Playground has no fields for keeps the parameters it was created with
      return current ?? {};
  }
}

/** `current` holds the parameters of the same target, when the pipe already sends to it. */
export function toSdkTargetParameters(
  target: PipeTargetInput,
  current?: PipeTargetParameters,
): PipeTargetParameters {
  return { ...kindParameters(target, current), InputTemplate: target.inputTemplate || undefined };
}
