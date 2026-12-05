import type { EventSourceMapping } from '../lambda-types';

export const MAX_BATCH_SIZE = 10_000;
export const MAX_BATCHING_WINDOW_SECONDS = 300;
export const MIN_MAXIMUM_CONCURRENCY = 2;
export const MAX_MAXIMUM_CONCURRENCY = 1000;
/** Lambda waits at least this long when a batch may hold more than 10 SQS messages. */
const LARGE_BATCH_THRESHOLD = 10;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

export interface PollerFields {
  batchSize: string;
  batchWindow: string;
  maximumConcurrency: string;
}

export interface PollerValues {
  batchSize: number;
  maximumBatchingWindowInSeconds: number;
  /** Null when the field is empty, which turns the limit off. */
  maximumConcurrency: number | null;
}

export type PollerErrors = Partial<Record<keyof PollerFields, string>>;

function parseWholeNumber(text: string): number | null {
  const trimmed = text.trim();
  return WHOLE_NUMBER_PATTERN.test(trimmed) ? Number(trimmed) : null;
}

/** Checks the "Event poller configuration" fields shared by Add trigger and Edit trigger. */
export function validatePollerFields(fields: PollerFields): {
  errors: PollerErrors;
  values: PollerValues | null;
} {
  const errors: PollerErrors = {};
  const batchSize = parseWholeNumber(fields.batchSize);
  if (batchSize === null || batchSize < 1 || batchSize > MAX_BATCH_SIZE) {
    errors.batchSize = `Enter a batch size between 1 and ${MAX_BATCH_SIZE}.`;
  }
  const batchWindow = fields.batchWindow.trim() === '' ? 0 : parseWholeNumber(fields.batchWindow);
  if (batchWindow === null || batchWindow > MAX_BATCHING_WINDOW_SECONDS) {
    errors.batchWindow = `Enter a batch window between 0 and ${MAX_BATCHING_WINDOW_SECONDS} seconds.`;
  } else if (batchSize !== null && batchSize > LARGE_BATCH_THRESHOLD && batchWindow < 1) {
    errors.batchWindow =
      'When the batch size is greater than 10, set the batch window to at least 1 second.';
  }
  const maximumConcurrency =
    fields.maximumConcurrency.trim() === '' ? null : parseWholeNumber(fields.maximumConcurrency);
  const concurrencyIsInvalid =
    fields.maximumConcurrency.trim() !== '' &&
    (maximumConcurrency === null ||
      maximumConcurrency < MIN_MAXIMUM_CONCURRENCY ||
      maximumConcurrency > MAX_MAXIMUM_CONCURRENCY);
  if (concurrencyIsInvalid) {
    errors.maximumConcurrency =
      'Specify a value between 2 and 1000. To deactivate, leave the box empty.';
  }
  if (Object.keys(errors).length > 0 || batchSize === null || batchWindow === null) {
    return { errors, values: null };
  }
  return {
    errors,
    values: { batchSize, maximumBatchingWindowInSeconds: batchWindow, maximumConcurrency },
  };
}

const ACTIVE_STATES = new Set(['Enabled', 'Enabling', 'Creating', 'Updating']);

/** "Activate trigger: Yes" in the console: the mapping is on or about to be. */
export function isTriggerActive(mapping: EventSourceMapping): boolean {
  return ACTIVE_STATES.has(mapping.state ?? '');
}
