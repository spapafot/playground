import {
  CreateEventSourceMappingCommand,
  DeleteEventSourceMappingCommand,
  type EventSourceMappingConfiguration,
  type EventSourceMappingMetric,
  type EventSourcePosition,
  type FunctionResponseType,
  GetEventSourceMappingCommand,
  type SourceAccessConfiguration,
  UpdateEventSourceMappingCommand,
  paginateListEventSourceMappings,
} from '@aws-sdk/client-lambda';
import { applyListEdit, assertLoadedState } from '../../shared/loaded-state.js';
import { mapsToRequestedFunction } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

const REPORT_BATCH_ITEM_FAILURES = 'ReportBatchItemFailures';
const EVENT_COUNT_METRICS = 'EventCount';

export interface PollerCapacity {
  minimum: number;
  maximum: number;
}

/** What a mapping lets change after it was created. Null turns a setting off. */
export interface EventSourceMappingSettings {
  enabled: boolean;
  batchSize?: number;
  maximumBatchingWindowInSeconds?: number;
  reportBatchItemFailures?: boolean;
  filterPatterns?: string[];
  /** Encrypts the filter criteria. */
  kmsKeyArn?: string | null;
  metricsEnabled?: boolean;
  /** Provisioned mode. */
  provisionedPollers?: PollerCapacity | null;
  /** SQS only. */
  maximumConcurrency?: number | null;
  /** The rest is for streams only; -1 means without a limit. */
  maximumRetryAttempts?: number;
  maximumRecordAgeInSeconds?: number;
  bisectBatchOnFunctionError?: boolean;
  parallelizationFactor?: number;
  tumblingWindowInSeconds?: number;
  onFailureDestinationArn?: string | null;
}

export interface CreateEventSourceMappingInput extends EventSourceMappingSettings {
  eventSourceArn: string;
  startingPosition?: EventSourcePosition;
  /** ISO 8601; only with AT_TIMESTAMP. */
  startingPositionTimestamp?: string;
  /** Amazon MSK. */
  topic?: string;
  consumerGroupId?: string;
  /** Amazon MQ. */
  queue?: string;
  virtualHost?: string;
  /** The Secrets Manager secret with the broker's user name and password. */
  credentialsSecretArn?: string;
  tags?: Record<string, string>;
}

export interface UpdateEventSourceMappingInput extends Partial<EventSourceMappingSettings> {
  /**
   * What the form showed. A filter that was added or removed since then stays that way. Other
   * limits of the provisioned mode refuse the save, because the two belong together.
   */
  loaded?: Partial<Pick<EventSourceMapping, 'filterPatterns' | 'provisionedPollers'>>;
}

export interface EventSourceMapping {
  uuid: string;
  eventSourceMappingArn: string | null;
  eventSourceArn: string | null;
  functionArn: string | null;
  state: string | null;
  stateTransitionReason: string | null;
  batchSize: number | null;
  maximumBatchingWindowInSeconds: number | null;
  maximumConcurrency: number | null;
  reportBatchItemFailures: boolean;
  filterPatterns: string[];
  lastModified: string | null;
  lastProcessingResult: string | null;
  kmsKeyArn: string | null;
  metricsEnabled: boolean;
  provisionedPollers: PollerCapacity | null;
  startingPosition: string | null;
  maximumRetryAttempts: number | null;
  maximumRecordAgeInSeconds: number | null;
  bisectBatchOnFunctionError: boolean | null;
  parallelizationFactor: number | null;
  tumblingWindowInSeconds: number | null;
  onFailureDestinationArn: string | null;
  topic: string | null;
  consumerGroupId: string | null;
  queue: string | null;
}

export function toEventSourceMapping(mapping: EventSourceMappingConfiguration): EventSourceMapping {
  const pollers = mapping.ProvisionedPollerConfig;
  return {
    uuid: mapping.UUID ?? '',
    eventSourceMappingArn: mapping.EventSourceMappingArn ?? null,
    eventSourceArn: mapping.EventSourceArn ?? null,
    functionArn: mapping.FunctionArn ?? null,
    state: mapping.State ?? null,
    stateTransitionReason: mapping.StateTransitionReason ?? null,
    batchSize: mapping.BatchSize ?? null,
    maximumBatchingWindowInSeconds: mapping.MaximumBatchingWindowInSeconds ?? null,
    maximumConcurrency: mapping.ScalingConfig?.MaximumConcurrency ?? null,
    reportBatchItemFailures: (mapping.FunctionResponseTypes ?? []).includes(
      REPORT_BATCH_ITEM_FAILURES,
    ),
    filterPatterns: (mapping.FilterCriteria?.Filters ?? []).flatMap((filter) =>
      filter.Pattern ? [filter.Pattern] : [],
    ),
    lastModified: mapping.LastModified ? new Date(mapping.LastModified).toISOString() : null,
    lastProcessingResult: mapping.LastProcessingResult ?? null,
    kmsKeyArn: mapping.KMSKeyArn ?? null,
    metricsEnabled: (mapping.MetricsConfig?.Metrics ?? []).includes(EVENT_COUNT_METRICS),
    provisionedPollers:
      pollers?.MinimumPollers !== undefined && pollers.MaximumPollers !== undefined
        ? { minimum: pollers.MinimumPollers, maximum: pollers.MaximumPollers }
        : null,
    startingPosition: mapping.StartingPosition ?? null,
    maximumRetryAttempts: mapping.MaximumRetryAttempts ?? null,
    maximumRecordAgeInSeconds: mapping.MaximumRecordAgeInSeconds ?? null,
    bisectBatchOnFunctionError: mapping.BisectBatchOnFunctionError ?? null,
    parallelizationFactor: mapping.ParallelizationFactor ?? null,
    tumblingWindowInSeconds: mapping.TumblingWindowInSeconds ?? null,
    onFailureDestinationArn: mapping.DestinationConfig?.OnFailure?.Destination ?? null,
    topic: mapping.Topics?.[0] ?? null,
    consumerGroupId: mapping.AmazonManagedKafkaEventSourceConfig?.ConsumerGroupId ?? null,
    queue: mapping.Queues?.[0] ?? null,
  };
}

async function listMappings(
  context: LambdaContext,
  filter: {
    FunctionName?: string;
    EventSourceArn?: string;
  },
): Promise<EventSourceMapping[]> {
  const mappings: EventSourceMapping[] = [];
  const paginator = paginateListEventSourceMappings({ client: context.lambda() }, filter);
  for await (const page of paginator) {
    mappings.push(...(page.EventSourceMappings ?? []).map(toEventSourceMapping));
  }
  return mappings;
}

export async function listEventSourceMappings(
  context: LambdaContext,
  functionName: string,
): Promise<EventSourceMapping[]> {
  const mappings = await listMappings(context, { FunctionName: functionName });
  return mappings.filter(({ functionArn }) => mapsToRequestedFunction(functionArn, functionName));
}

export async function listAllEventSourceMappings(
  context: LambdaContext,
): Promise<EventSourceMapping[]> {
  return listMappings(context, {});
}

/** One mapping with its filters, which the lists leave out when a KMS key encrypts them. */
export async function getEventSourceMapping(
  context: LambdaContext,
  uuid: string,
): Promise<EventSourceMapping> {
  return toEventSourceMapping(
    await context.lambda().send(new GetEventSourceMappingCommand({ UUID: uuid })),
  );
}

/** The triggers of every function that reads from one source, for example a queue's. */
export async function listEventSourceMappingsForSource(
  context: LambdaContext,
  eventSourceArn: string,
): Promise<EventSourceMapping[]> {
  return listMappings(context, { EventSourceArn: eventSourceArn });
}

/** Absent settings stay as they are; the empty objects are how Lambda turns one off. */
function toSettingsParameters(settings: Partial<EventSourceMappingSettings>) {
  const {
    maximumConcurrency,
    provisionedPollers,
    onFailureDestinationArn,
    filterPatterns,
    metricsEnabled,
    reportBatchItemFailures,
  } = settings;
  return {
    Enabled: settings.enabled,
    BatchSize: settings.batchSize,
    MaximumBatchingWindowInSeconds: settings.maximumBatchingWindowInSeconds,
    MaximumRetryAttempts: settings.maximumRetryAttempts,
    MaximumRecordAgeInSeconds: settings.maximumRecordAgeInSeconds,
    BisectBatchOnFunctionError: settings.bisectBatchOnFunctionError,
    ParallelizationFactor: settings.parallelizationFactor,
    TumblingWindowInSeconds: settings.tumblingWindowInSeconds,
    KMSKeyArn: settings.kmsKeyArn === null ? '' : settings.kmsKeyArn,
    ScalingConfig:
      maximumConcurrency === undefined
        ? undefined
        : maximumConcurrency === null
          ? {}
          : { MaximumConcurrency: maximumConcurrency },
    ProvisionedPollerConfig:
      provisionedPollers === undefined
        ? undefined
        : provisionedPollers === null
          ? {}
          : {
              MinimumPollers: provisionedPollers.minimum,
              MaximumPollers: provisionedPollers.maximum,
            },
    DestinationConfig:
      onFailureDestinationArn === undefined
        ? undefined
        : { OnFailure: { Destination: onFailureDestinationArn ?? undefined } },
    FilterCriteria: filterPatterns && {
      Filters: filterPatterns.map((pattern) => ({ Pattern: pattern })),
    },
    MetricsConfig:
      metricsEnabled === undefined
        ? undefined
        : { Metrics: metricsEnabled ? [EVENT_COUNT_METRICS as EventSourceMappingMetric] : [] },
    FunctionResponseTypes:
      reportBatchItemFailures === undefined
        ? undefined
        : reportBatchItemFailures
          ? [REPORT_BATCH_ITEM_FAILURES as FunctionResponseType]
          : [],
  };
}

function toSourceAccess(input: CreateEventSourceMappingInput): SourceAccessConfiguration[] {
  const configurations: SourceAccessConfiguration[] = [];
  if (input.credentialsSecretArn) {
    configurations.push({ Type: 'BASIC_AUTH', URI: input.credentialsSecretArn });
  }
  if (input.virtualHost) configurations.push({ Type: 'VIRTUAL_HOST', URI: input.virtualHost });
  return configurations;
}

export async function createEventSourceMapping(
  context: LambdaContext,
  functionName: string,
  input: CreateEventSourceMappingInput,
): Promise<EventSourceMapping> {
  const sourceAccess = toSourceAccess(input);
  const created = await context.lambda().send(
    new CreateEventSourceMappingCommand({
      ...toSettingsParameters(input),
      FunctionName: functionName,
      EventSourceArn: input.eventSourceArn,
      StartingPosition: input.startingPosition,
      StartingPositionTimestamp: input.startingPositionTimestamp
        ? new Date(input.startingPositionTimestamp)
        : undefined,
      Topics: input.topic ? [input.topic] : undefined,
      AmazonManagedKafkaEventSourceConfig: input.consumerGroupId
        ? { ConsumerGroupId: input.consumerGroupId }
        : undefined,
      Queues: input.queue ? [input.queue] : undefined,
      SourceAccessConfigurations: sourceAccess.length > 0 ? sourceAccess : undefined,
      Tags: input.tags,
    }),
  );
  return toEventSourceMapping(created);
}

/** Lambda replaces the list, and other programs can turn on metrics that Playground doesn't show. */
function withEventCount(
  current: EventSourceMappingConfiguration,
  isEnabled: boolean,
): EventSourceMappingMetric[] {
  const metrics = current.MetricsConfig?.Metrics ?? [];
  const otherMetrics = metrics.filter((metric) => metric !== EVENT_COUNT_METRICS);
  return isEnabled ? [EVENT_COUNT_METRICS, ...otherMetrics] : otherMetrics;
}

export async function updateEventSourceMapping(
  context: LambdaContext,
  uuid: string,
  { loaded, ...settings }: UpdateEventSourceMappingInput,
): Promise<EventSourceMapping> {
  const current = await context.lambda().send(new GetEventSourceMappingCommand({ UUID: uuid }));
  const stored = toEventSourceMapping(current);
  const { metricsEnabled, filterPatterns } = settings;
  if (settings.provisionedPollers !== undefined) {
    assertLoadedState(
      'The provisioned mode of this event source mapping',
      loaded?.provisionedPollers,
      stored.provisionedPollers,
    );
  }
  const newFilterPatterns =
    filterPatterns && loaded?.filterPatterns
      ? applyListEdit(stored.filterPatterns, loaded.filterPatterns, filterPatterns)
      : filterPatterns;
  const updated = await context.lambda().send(
    new UpdateEventSourceMappingCommand({
      ...toSettingsParameters({ ...settings, filterPatterns: newFilterPatterns }),
      MetricsConfig:
        metricsEnabled === undefined
          ? undefined
          : { Metrics: withEventCount(current, metricsEnabled) },
      UUID: uuid,
    }),
  );
  return toEventSourceMapping(updated);
}

export async function deleteEventSourceMapping(
  context: LambdaContext,
  uuid: string,
): Promise<void> {
  await context.lambda().send(new DeleteEventSourceMappingCommand({ UUID: uuid }));
}
