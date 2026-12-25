import {
  type DateTimeValue,
  EMPTY_DATE_TIME,
  fromIso,
  isDateTimeComplete,
  utcToIso,
} from '../../../components/date-time-value';
import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import { arnError } from '../targets/arn-error';
import type { PipeDetail, PipeInput, PipeSourceKind, StreamStartingPosition } from './pipe-types';

const WHOLE_NUMBER_PATTERN = /^\d+$/;
const NO_LIMIT = -1;
const MAX_BATCH_SIZE = 10_000;
const MAX_BATCHING_WINDOW_SECONDS = 300;
const MIN_RECORD_AGE_SECONDS = 60;
const MAX_RECORD_AGE_SECONDS = 604_800;
const MAX_RETRY_ATTEMPTS = 10_000;
const MAX_PARALLELIZATION_FACTOR = 10;
/** What EventBridge Pipes uses for every source, and the most that a queue target takes. */
const DEFAULT_BATCH_SIZE = '10';

export interface PipeSourceDraft {
  kind: PipeSourceKind | null;
  arn: string;
  batchSize: string;
  batchingWindow: string;
  startingPosition: StreamStartingPosition;
  startingAt: DateTimeValue;
  /** Empty for no limit, like the retry attempts. */
  maximumRecordAge: string;
  maximumRetryAttempts: string;
  parallelizationFactor: string;
  splitsFailedBatches: boolean;
  deadLetterQueueArn: string;
}

export type PipeSourceErrors = Partial<Record<keyof PipeSourceDraft, string>>;

export const EMPTY_PIPE_SOURCE: PipeSourceDraft = {
  kind: null,
  arn: '',
  batchSize: DEFAULT_BATCH_SIZE,
  batchingWindow: '0',
  startingPosition: 'LATEST',
  startingAt: EMPTY_DATE_TIME,
  maximumRecordAge: '',
  maximumRetryAttempts: '',
  parallelizationFactor: '1',
  splitsFailedBatches: false,
  deadLetterQueueArn: '',
};

export function isStreamSource(kind: PipeSourceKind | null): boolean {
  return kind === 'kinesis' || kind === 'dynamodb';
}

function limitToText(limit: number): string {
  return limit === NO_LIMIT ? '' : String(limit);
}

export function pipeSourceToDraft(pipe: PipeDetail): PipeSourceDraft {
  const { batchSize, batchingWindowInSeconds, stream } = pipe.source;
  return {
    ...EMPTY_PIPE_SOURCE,
    kind: pipe.sourceKind,
    arn: pipe.sourceArn,
    batchSize: batchSize === null ? DEFAULT_BATCH_SIZE : String(batchSize),
    batchingWindow: String(batchingWindowInSeconds),
    ...(stream
      ? {
          startingPosition: stream.startingPosition,
          startingAt: fromIso(stream.startingAt),
          maximumRecordAge: limitToText(stream.maximumRecordAgeInSeconds),
          maximumRetryAttempts: limitToText(stream.maximumRetryAttempts),
          parallelizationFactor: String(stream.parallelizationFactor),
          splitsFailedBatches: stream.splitsFailedBatches,
          deadLetterQueueArn: stream.deadLetterQueueArn ?? '',
        }
      : {}),
  };
}

function rangeError(text: string, minimum: number, maximum: number): string | undefined {
  const value = text.trim();
  return WHOLE_NUMBER_PATTERN.test(value) && Number(value) >= minimum && Number(value) <= maximum
    ? undefined
    : `Enter a whole number from ${minimum} to ${maximum}.`;
}

function validateStream(draft: PipeSourceDraft): PipeSourceErrors {
  const errors: PipeSourceErrors = {};
  if (draft.startingPosition === 'AT_TIMESTAMP' && !isDateTimeComplete(draft.startingAt)) {
    errors.startingAt = 'Enter a date and a time.';
  }
  if (draft.maximumRecordAge.trim()) {
    errors.maximumRecordAge = rangeError(
      draft.maximumRecordAge,
      MIN_RECORD_AGE_SECONDS,
      MAX_RECORD_AGE_SECONDS,
    );
  }
  if (draft.maximumRetryAttempts.trim()) {
    errors.maximumRetryAttempts = rangeError(draft.maximumRetryAttempts, 0, MAX_RETRY_ATTEMPTS);
  }
  errors.parallelizationFactor = rangeError(
    draft.parallelizationFactor,
    1,
    MAX_PARALLELIZATION_FACTOR,
  );
  if (draft.deadLetterQueueArn.trim()) {
    errors.deadLetterQueueArn = arnError(draft.deadLetterQueueArn, '') ?? undefined;
  }
  return errors;
}

/** Only the fields with an error are present. */
export function validatePipeSource(draft: PipeSourceDraft): PipeSourceErrors {
  if (!draft.kind) return { kind: 'Choose a source.' };
  // Playground has no fields for the other sources, so there is nothing to check
  if (draft.kind === 'other') return {};
  const errors: PipeSourceErrors = {
    arn: arnError(draft.arn, 'Choose or enter a source.') ?? undefined,
    batchSize: rangeError(draft.batchSize, 1, MAX_BATCH_SIZE),
    batchingWindow: rangeError(draft.batchingWindow, 0, MAX_BATCHING_WINDOW_SECONDS),
    ...(isStreamSource(draft.kind) ? validateStream(draft) : {}),
  };
  return Object.fromEntries(Object.entries(errors).filter(([, error]) => error !== undefined));
}

/** The user's changes, put into the source as somebody else saved it meanwhile. */
export function reapplySourceEdits(
  opened: PipeSourceDraft,
  current: PipeSourceDraft,
  reopened: PipeSourceDraft,
): PipeSourceDraft {
  return reapplyFields(opened, current, reopened, [
    // A queue takes a batch of more than 10 messages only with a batching window
    ['batchSize', 'batchingWindow'],
    ['startingPosition', 'startingAt'],
  ]);
}

/** Only the settings that an edit can change. */
export function describePipeSource(draft: PipeSourceDraft): FieldTexts {
  return {
    'Batch size': draft.batchSize,
    'Batch window': `${draft.batchingWindow} seconds`,
    'Maximum age of record': draft.maximumRecordAge,
    'Retry attempts': draft.maximumRetryAttempts,
    'Concurrent batches per shard': draft.parallelizationFactor,
    'Split batch on error': draft.splitsFailedBatches ? 'On' : 'Off',
    'Dead-letter queue': draft.deadLetterQueueArn,
  };
}

/** The source of a stored pipe, in the shape that a save takes. */
export function storedPipeSource({ source }: PipeDetail): PipeInput['source'] {
  const { batchSize, batchingWindowInSeconds, stream } = source;
  return {
    batchSize: batchSize ?? undefined,
    batchingWindowInSeconds,
    stream: stream
      ? {
          ...stream,
          startingAt: stream.startingAt ?? undefined,
          deadLetterQueueArn: stream.deadLetterQueueArn ?? undefined,
        }
      : undefined,
  };
}

function textToLimit(text: string): number {
  return text.trim() ? Number(text.trim()) : NO_LIMIT;
}

/** Call it only with a draft that has no errors. */
export function buildPipeSource(draft: PipeSourceDraft): PipeInput['source'] {
  const deadLetterQueueArn = draft.deadLetterQueueArn.trim();
  return {
    batchSize: Number(draft.batchSize.trim()),
    batchingWindowInSeconds: Number(draft.batchingWindow.trim()),
    ...(isStreamSource(draft.kind)
      ? {
          stream: {
            startingPosition: draft.startingPosition,
            ...(draft.startingPosition === 'AT_TIMESTAMP'
              ? { startingAt: utcToIso(draft.startingAt) }
              : {}),
            maximumRecordAgeInSeconds: textToLimit(draft.maximumRecordAge),
            maximumRetryAttempts: textToLimit(draft.maximumRetryAttempts),
            parallelizationFactor: Number(draft.parallelizationFactor.trim()),
            splitsFailedBatches: draft.splitsFailedBatches,
            ...(deadLetterQueueArn ? { deadLetterQueueArn } : {}),
          },
        }
      : {}),
  };
}
