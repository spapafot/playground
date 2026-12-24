import { changedFields } from '../../../utils/changed-fields';
import { getJsonErrorText } from '../../../utils/json';
import type {
  CreateEventSourceMappingInput,
  EventSourceMapping,
  UpdateEventSourceMappingInput,
} from '../lambda-types';

export const MAX_FILTERS = 5;
const MAX_BATCH_SIZE = 10_000;
const MAX_BATCHING_WINDOW_SECONDS = 300;
const MIN_MAXIMUM_CONCURRENCY = 2;
const MAX_MAXIMUM_CONCURRENCY = 1000;
/** Lambda waits at least this long when a batch may hold more than 10 SQS messages. */
const LARGE_BATCH_THRESHOLD = 10;
const MAX_POLLERS = 2000;
const MAX_RETRY_ATTEMPTS = 10_000;
const MIN_RECORD_AGE_SECONDS = 60;
const MAX_RECORD_AGE_SECONDS = 604_800;
const MAX_PARALLELIZATION = 10;
const MAX_TUMBLING_WINDOW_SECONDS = 900;
const UNLIMITED = -1;
const DEFAULT_MINIMUM_POLLERS = 2;
const DEFAULT_MAXIMUM_POLLERS = 10;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

export type PollerSource = 'sqs' | 'dynamodb' | 'kinesis' | 'kafka' | 'mq';

/** Which settings a source has, with the console's default batch size. */
export interface PollerCapabilities {
  defaultBatchSize: number;
  /** A record stream keeps its records, so it needs a place to start from. */
  startingPosition: boolean;
  maximumConcurrency: boolean;
  provisionedMode: boolean;
  metrics: boolean;
  reportFailures: boolean;
  /** Retries, record age, batch splitting, parallel batches and tumbling windows. */
  shardSettings: boolean;
  onFailureDestination: boolean;
}

const SHARD_SOURCE: PollerCapabilities = {
  defaultBatchSize: 100,
  startingPosition: true,
  maximumConcurrency: false,
  provisionedMode: false,
  metrics: true,
  reportFailures: true,
  shardSettings: true,
  onFailureDestination: true,
};

export const POLLER_CAPABILITIES: Record<PollerSource, PollerCapabilities> = {
  sqs: {
    defaultBatchSize: 10,
    startingPosition: false,
    maximumConcurrency: true,
    provisionedMode: true,
    metrics: true,
    reportFailures: true,
    shardSettings: false,
    onFailureDestination: false,
  },
  dynamodb: SHARD_SOURCE,
  kinesis: SHARD_SOURCE,
  kafka: {
    ...SHARD_SOURCE,
    provisionedMode: true,
    metrics: false,
    reportFailures: false,
    shardSettings: false,
  },
  mq: {
    ...SHARD_SOURCE,
    startingPosition: false,
    metrics: false,
    reportFailures: false,
    shardSettings: false,
    onFailureDestination: false,
  },
};

/** The source an ARN names, or null for one whose settings Playground does not know. */
export function pollerSourceOf(eventSourceArn: string | null): PollerSource | null {
  const service = eventSourceArn?.split(':')[2] ?? '';
  return service in POLLER_CAPABILITIES ? (service as PollerSource) : null;
}

/** The text of every field; which ones show and count depends on the capabilities. */
export interface PollerDraft {
  isActive: boolean;
  batchSize: string;
  batchWindow: string;
  maximumConcurrency: string;
  reportFailures: boolean;
  metricsEnabled: boolean;
  isProvisioned: boolean;
  minimumPollers: string;
  maximumPollers: string;
  filters: string[];
  isFilterEncrypted: boolean;
  kmsKeyArn: string;
  retryAttempts: string;
  recordAge: string;
  splitBatch: boolean;
  parallelization: string;
  tumblingWindow: string;
  onFailureArn: string;
}

export type PollerErrors = Partial<Record<keyof PollerDraft, string>> & {
  /** By the position of the filter. */
  filterErrors?: (string | undefined)[];
};

export function newPollerDraft({ defaultBatchSize }: PollerCapabilities): PollerDraft {
  return {
    isActive: false,
    batchSize: String(defaultBatchSize),
    batchWindow: '0',
    maximumConcurrency: '',
    reportFailures: false,
    metricsEnabled: false,
    isProvisioned: false,
    minimumPollers: String(DEFAULT_MINIMUM_POLLERS),
    maximumPollers: String(DEFAULT_MAXIMUM_POLLERS),
    filters: [],
    isFilterEncrypted: false,
    kmsKeyArn: '',
    retryAttempts: '',
    recordAge: '',
    splitBatch: false,
    parallelization: '1',
    tumblingWindow: '0',
    onFailureArn: '',
  };
}

/** Unlimited retries and ages are empty fields. */
function limitText(value: number | null): string {
  return value === null || value === UNLIMITED ? '' : String(value);
}

export function toPollerDraft(mapping: EventSourceMapping): PollerDraft {
  return {
    isActive: isTriggerActive(mapping),
    batchSize: String(mapping.batchSize ?? ''),
    batchWindow: String(mapping.maximumBatchingWindowInSeconds ?? 0),
    maximumConcurrency: limitText(mapping.maximumConcurrency),
    reportFailures: mapping.reportBatchItemFailures,
    metricsEnabled: mapping.metricsEnabled,
    isProvisioned: mapping.provisionedPollers !== null,
    minimumPollers: String(mapping.provisionedPollers?.minimum ?? DEFAULT_MINIMUM_POLLERS),
    maximumPollers: String(mapping.provisionedPollers?.maximum ?? DEFAULT_MAXIMUM_POLLERS),
    filters: mapping.filterPatterns,
    isFilterEncrypted: mapping.kmsKeyArn !== null,
    kmsKeyArn: mapping.kmsKeyArn ?? '',
    retryAttempts: limitText(mapping.maximumRetryAttempts),
    recordAge: limitText(mapping.maximumRecordAgeInSeconds),
    splitBatch: mapping.bisectBatchOnFunctionError ?? false,
    parallelization: String(mapping.parallelizationFactor ?? 1),
    tumblingWindow: String(mapping.tumblingWindowInSeconds ?? 0),
    onFailureArn: mapping.onFailureDestinationArn ?? '',
  };
}

/** Null for text that is no whole number between the limits. */
function parseBetween(text: string, minimum: number, maximum: number): number | null {
  const trimmed = text.trim();
  if (!WHOLE_NUMBER_PATTERN.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= minimum && value <= maximum ? value : null;
}

function isEmpty(text: string): boolean {
  return text.trim() === '';
}

/** Checks the fields that the source has; the others never block the form. */
export function validatePoller(draft: PollerDraft, has: PollerCapabilities): PollerErrors {
  const errors: PollerErrors = {};
  const check = (
    field:
      | 'batchSize'
      | 'batchWindow'
      | 'maximumConcurrency'
      | 'retryAttempts'
      | 'recordAge'
      | 'parallelization'
      | 'tumblingWindow'
      | 'minimumPollers'
      | 'maximumPollers',
    minimum: number,
    maximum: number,
    message: string,
  ) => {
    const value = parseBetween(draft[field], minimum, maximum);
    if (value === null) errors[field] = message;
    return value;
  };

  const batchSize = check(
    'batchSize',
    1,
    MAX_BATCH_SIZE,
    `Enter a batch size between 1 and ${MAX_BATCH_SIZE}.`,
  );
  const batchWindow = isEmpty(draft.batchWindow)
    ? 0
    : check(
        'batchWindow',
        0,
        MAX_BATCHING_WINDOW_SECONDS,
        `Enter a batch window between 0 and ${MAX_BATCHING_WINDOW_SECONDS} seconds.`,
      );
  if (has.maximumConcurrency) {
    if ((batchSize ?? 0) > LARGE_BATCH_THRESHOLD && batchWindow === 0) {
      errors.batchWindow =
        'When the batch size is greater than 10, set the batch window to at least 1 second.';
    }
    if (!isEmpty(draft.maximumConcurrency)) {
      check(
        'maximumConcurrency',
        MIN_MAXIMUM_CONCURRENCY,
        MAX_MAXIMUM_CONCURRENCY,
        'Specify a value between 2 and 1000. To deactivate, leave the box empty.',
      );
    }
  }
  if (has.provisionedMode && draft.isProvisioned) {
    const range = `Enter a number of event pollers between 1 and ${MAX_POLLERS}.`;
    const minimum = check('minimumPollers', 1, MAX_POLLERS, range);
    const maximum = check('maximumPollers', 1, MAX_POLLERS, range);
    if (minimum !== null && maximum !== null && minimum > maximum) {
      errors.maximumPollers = 'The maximum cannot be lower than the minimum.';
    }
  }
  if (has.shardSettings) {
    if (!isEmpty(draft.retryAttempts)) {
      check(
        'retryAttempts',
        0,
        MAX_RETRY_ATTEMPTS,
        `Enter a number between 0 and ${MAX_RETRY_ATTEMPTS}, or leave the box empty.`,
      );
    }
    if (!isEmpty(draft.recordAge)) {
      check(
        'recordAge',
        MIN_RECORD_AGE_SECONDS,
        MAX_RECORD_AGE_SECONDS,
        `Enter ${MIN_RECORD_AGE_SECONDS} to ${MAX_RECORD_AGE_SECONDS} seconds, or leave the box empty.`,
      );
    }
    check(
      'parallelization',
      1,
      MAX_PARALLELIZATION,
      `Enter a number between 1 and ${MAX_PARALLELIZATION}.`,
    );
    check(
      'tumblingWindow',
      0,
      MAX_TUMBLING_WINDOW_SECONDS,
      `Enter a duration between 0 and ${MAX_TUMBLING_WINDOW_SECONDS} seconds.`,
    );
  }
  const filterErrors = draft.filters.map((filter) =>
    isEmpty(filter) ? 'Enter a filter or remove it.' : getJsonErrorText(filter),
  );
  if (filterErrors.some(Boolean)) errors.filterErrors = filterErrors;
  if (draft.filters.length > 0 && draft.isFilterEncrypted && !draft.kmsKeyArn.startsWith('arn:')) {
    errors.kmsKeyArn = 'Choose a KMS key or enter its ARN.';
  }
  return errors;
}

export function hasErrors(errors: object): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

function limitValue(text: string): number {
  return isEmpty(text) ? UNLIMITED : Number(text);
}

/** Every setting of the source, so saving turns off what was cleared. */
export function toPollerUpdate(
  draft: PollerDraft,
  has: PollerCapabilities,
): UpdateEventSourceMappingInput & { enabled: boolean } {
  const isEncrypted = draft.filters.length > 0 && draft.isFilterEncrypted;
  return {
    enabled: draft.isActive,
    batchSize: Number(draft.batchSize),
    maximumBatchingWindowInSeconds: Number(draft.batchWindow),
    filterPatterns: draft.filters,
    kmsKeyArn: isEncrypted ? draft.kmsKeyArn : null,
    ...(has.maximumConcurrency && {
      maximumConcurrency: isEmpty(draft.maximumConcurrency)
        ? null
        : Number(draft.maximumConcurrency),
    }),
    ...(has.reportFailures && { reportBatchItemFailures: draft.reportFailures }),
    ...(has.metrics && { metricsEnabled: draft.metricsEnabled }),
    ...(has.provisionedMode && {
      provisionedPollers: draft.isProvisioned
        ? { minimum: Number(draft.minimumPollers), maximum: Number(draft.maximumPollers) }
        : null,
    }),
    ...(has.shardSettings && {
      maximumRetryAttempts: limitValue(draft.retryAttempts),
      maximumRecordAgeInSeconds: limitValue(draft.recordAge),
      bisectBatchOnFunctionError: draft.splitBatch,
      parallelizationFactor: Number(draft.parallelization),
      tumblingWindowInSeconds: Number(draft.tumblingWindow),
    }),
    ...(has.onFailureDestination && { onFailureDestinationArn: draft.onFailureArn || null }),
  };
}

/**
 * Only the settings that differ from the mapping that the form was opened with. New limits of the
 * provisioned mode go with the `stored` ones, so that the API can refuse to replace others.
 */
export function toPollerChanges(
  mapping: EventSourceMapping,
  draft: PollerDraft,
  has: PollerCapabilities,
  { provisionedPollers }: EventSourceMapping,
): UpdateEventSourceMappingInput {
  const changes: UpdateEventSourceMappingInput = changedFields(
    toPollerUpdate(toPollerDraft(mapping), has),
    toPollerUpdate(draft, has),
  );
  const loaded: UpdateEventSourceMappingInput['loaded'] = {
    ...(changes.filterPatterns && { filterPatterns: mapping.filterPatterns }),
    ...(changes.provisionedPollers !== undefined && { provisionedPollers }),
  };
  return Object.keys(loaded).length > 0 ? { ...changes, loaded } : changes;
}

/** A new mapping leaves out what is off, because the API refuses some defaults per source. */
export function toPollerSettings(
  draft: PollerDraft,
  has: PollerCapabilities,
): Omit<CreateEventSourceMappingInput, 'eventSourceArn'> {
  const { enabled, ...settings } = toPollerUpdate(draft, has);
  const entries = Object.entries(settings).filter(
    ([, value]) =>
      value !== null && value !== false && !(Array.isArray(value) && value.length === 0),
  );
  return { enabled, ...Object.fromEntries(entries) };
}

const ACTIVE_STATES = new Set(['Enabled', 'Enabling', 'Creating', 'Updating']);

/** "Activate trigger: Yes" in the console: the mapping is on or about to be. */
export function isTriggerActive(mapping: EventSourceMapping): boolean {
  return ACTIVE_STATES.has(mapping.state ?? '');
}
