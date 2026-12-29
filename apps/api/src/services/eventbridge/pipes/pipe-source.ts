import type {
  FilterCriteria,
  PipeSourceParameters,
  UpdatePipeSourceParameters,
} from '@aws-sdk/client-pipes';
import { z } from 'zod';
import { MAX_ARN_LENGTH, MAX_EVENT_PATTERN_LENGTH } from '../schemas.js';

const MAX_BATCH_SIZE = 10_000;
const MAX_BATCHING_WINDOW_SECONDS = 300;
const MAX_FILTERS = 5;
const MAX_RECORD_AGE_SECONDS = 604_800;
const MAX_RETRY_ATTEMPTS = 10_000;
const MAX_PARALLELIZATION_FACTOR = 10;
/** Both "maximum" settings of a stream take -1 for "no limit". */
const NO_LIMIT = -1;
const SERVICE_SEGMENT = 2;

export type PipeSourceKind = 'sqs' | 'kinesis' | 'dynamodb' | 'other';

const streamSettingsSchema = z.object({
  startingPosition: z.enum(['LATEST', 'TRIM_HORIZON', 'AT_TIMESTAMP']),
  /** Needed for AT_TIMESTAMP, which only Kinesis streams accept. */
  startingAt: z.iso.datetime().optional(),
  maximumRecordAgeInSeconds: z.int().min(NO_LIMIT).max(MAX_RECORD_AGE_SECONDS),
  maximumRetryAttempts: z.int().min(NO_LIMIT).max(MAX_RETRY_ATTEMPTS),
  parallelizationFactor: z.int().min(1).max(MAX_PARALLELIZATION_FACTOR),
  /** Halves a failed batch and tries both parts. */
  splitsFailedBatches: z.boolean(),
  deadLetterQueueArn: z
    .string()
    .max(MAX_ARN_LENGTH)
    .startsWith('arn:', 'ARNs start with "arn:"')
    .optional(),
});

export const pipeSourceSettingsSchema = z.object({
  batchSize: z.int().min(1).max(MAX_BATCH_SIZE),
  batchingWindowInSeconds: z.int().min(0).max(MAX_BATCHING_WINDOW_SECONDS),
  stream: streamSettingsSchema.optional(),
});

export const pipeFiltersSchema = z
  .array(z.string().min(1).max(MAX_EVENT_PATTERN_LENGTH))
  .max(MAX_FILTERS);

/** The settings that a page was opened with. They are only compared, so nothing is refused. */
export const loadedPipeSourceSchema = z.object({
  batchSize: z.number().optional(),
  batchingWindowInSeconds: z.number().optional(),
  stream: z
    .object({
      startingPosition: z.enum(['LATEST', 'TRIM_HORIZON', 'AT_TIMESTAMP']),
      startingAt: z.string().optional(),
      maximumRecordAgeInSeconds: z.number(),
      maximumRetryAttempts: z.number(),
      parallelizationFactor: z.number(),
      splitsFailedBatches: z.boolean(),
      deadLetterQueueArn: z.string().optional(),
    })
    .optional(),
});

export type PipeSourceSettingsInput = z.infer<typeof pipeSourceSettingsSchema>;
type StreamSettingsInput = z.infer<typeof streamSettingsSchema>;
/** EventBridge has a batch size of its own for a pipe without one. */
export type PipeSourceChange = Partial<PipeSourceSettingsInput>;

export interface PipeSourceSettings {
  batchSize: number | null;
  batchingWindowInSeconds: number;
  stream: {
    startingPosition: StreamSettingsInput['startingPosition'];
    startingAt: string | null;
    maximumRecordAgeInSeconds: number;
    maximumRetryAttempts: number;
    parallelizationFactor: number;
    splitsFailedBatches: boolean;
    deadLetterQueueArn: string | null;
  } | null;
}

export function pipeSourceKind(arn: string): PipeSourceKind {
  const service = arn.split(':')[SERVICE_SEGMENT];
  return service === 'sqs' || service === 'kinesis' || service === 'dynamodb' ? service : 'other';
}

export function toPipeSourceSettings(
  parameters: PipeSourceParameters | undefined,
): PipeSourceSettings {
  const kinesis = parameters?.KinesisStreamParameters;
  const stream = kinesis ?? parameters?.DynamoDBStreamParameters;
  const batching = stream ?? parameters?.SqsQueueParameters;
  return {
    batchSize: batching?.BatchSize ?? null,
    batchingWindowInSeconds: batching?.MaximumBatchingWindowInSeconds ?? 0,
    stream: stream
      ? {
          startingPosition: stream.StartingPosition ?? 'LATEST',
          startingAt: kinesis?.StartingPositionTimestamp?.toISOString() ?? null,
          maximumRecordAgeInSeconds: stream.MaximumRecordAgeInSeconds ?? NO_LIMIT,
          maximumRetryAttempts: stream.MaximumRetryAttempts ?? NO_LIMIT,
          parallelizationFactor: stream.ParallelizationFactor ?? 1,
          splitsFailedBatches: stream.OnPartialBatchItemFailure === 'AUTOMATIC_BISECT',
          deadLetterQueueArn: stream.DeadLetterConfig?.Arn ?? null,
        }
      : null,
  };
}

export function toPipeFilters(parameters: PipeSourceParameters | undefined): string[] {
  return (parameters?.FilterCriteria?.Filters ?? []).flatMap(({ Pattern }) => Pattern ?? []);
}

/**
 * UpdatePipe replaces the parameters of a source as a whole, and older emulators keep what they
 * aren't sent, so every setting is named, an empty one included.
 */
function streamParameters(settings: PipeSourceChange, stream: StreamSettingsInput) {
  return {
    BatchSize: settings.batchSize,
    MaximumBatchingWindowInSeconds: settings.batchingWindowInSeconds,
    MaximumRecordAgeInSeconds: stream.maximumRecordAgeInSeconds,
    MaximumRetryAttempts: stream.maximumRetryAttempts,
    ParallelizationFactor: stream.parallelizationFactor,
    OnPartialBatchItemFailure: stream.splitsFailedBatches
      ? ('AUTOMATIC_BISECT' as const)
      : undefined,
    DeadLetterConfig: stream.deadLetterQueueArn ? { Arn: stream.deadLetterQueueArn } : {},
  };
}

export function toFilterCriteria(filters: string[]): FilterCriteria {
  return { Filters: filters.map((Pattern) => ({ Pattern })) };
}

/** What can change after the pipe exists: everything except where a stream starts. */
export function toUpdatedSourceParameters(
  kind: PipeSourceKind,
  settings: PipeSourceChange,
): UpdatePipeSourceParameters {
  if (kind === 'sqs') {
    return {
      SqsQueueParameters: {
        BatchSize: settings.batchSize,
        MaximumBatchingWindowInSeconds: settings.batchingWindowInSeconds,
      },
    };
  }
  if (!settings.stream) return {};
  const parameters = streamParameters(settings, settings.stream);
  if (kind === 'kinesis') return { KinesisStreamParameters: parameters };
  if (kind === 'dynamodb') return { DynamoDBStreamParameters: parameters };
  return {};
}

export function toCreatedSourceParameters(
  kind: PipeSourceKind,
  settings: PipeSourceSettingsInput,
  filters: string[],
): PipeSourceParameters {
  const { KinesisStreamParameters, DynamoDBStreamParameters, SqsQueueParameters } =
    toUpdatedSourceParameters(kind, settings);
  const { stream } = settings;
  return {
    FilterCriteria: toFilterCriteria(filters),
    SqsQueueParameters,
    KinesisStreamParameters: KinesisStreamParameters && {
      ...KinesisStreamParameters,
      StartingPosition: stream?.startingPosition,
      StartingPositionTimestamp: stream?.startingAt ? new Date(stream.startingAt) : undefined,
    },
    DynamoDBStreamParameters: DynamoDBStreamParameters && {
      ...DynamoDBStreamParameters,
      StartingPosition: stream?.startingPosition === 'TRIM_HORIZON' ? 'TRIM_HORIZON' : 'LATEST',
    },
  };
}
