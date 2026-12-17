import {
  CreateEventSourceMappingCommand,
  DeleteEventSourceMappingCommand,
  type EventSourceMappingConfiguration,
  UpdateEventSourceMappingCommand,
  paginateListEventSourceMappings,
} from '@aws-sdk/client-lambda';
import type { LambdaContext } from '../lambda-context.js';

const REPORT_BATCH_ITEM_FAILURES = 'ReportBatchItemFailures';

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
}

export interface CreateEventSourceMappingInput {
  eventSourceArn: string;
  enabled: boolean;
  batchSize?: number;
  maximumBatchingWindowInSeconds?: number;
  maximumConcurrency?: number;
  reportBatchItemFailures?: boolean;
  filterPatterns?: string[];
}

export interface UpdateEventSourceMappingInput {
  enabled?: boolean;
  batchSize?: number;
  maximumBatchingWindowInSeconds?: number;
  /** Null turns the limit off. */
  maximumConcurrency?: number | null;
}

export function toEventSourceMapping(mapping: EventSourceMappingConfiguration): EventSourceMapping {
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
  return listMappings(context, { FunctionName: functionName });
}

/** The triggers of every function that reads from one source, for example a queue's. */
export async function listEventSourceMappingsForSource(
  context: LambdaContext,
  eventSourceArn: string,
): Promise<EventSourceMapping[]> {
  return listMappings(context, { EventSourceArn: eventSourceArn });
}

export async function createEventSourceMapping(
  context: LambdaContext,
  functionName: string,
  input: CreateEventSourceMappingInput,
): Promise<EventSourceMapping> {
  const filterPatterns = input.filterPatterns ?? [];
  const created = await context.lambda().send(
    new CreateEventSourceMappingCommand({
      FunctionName: functionName,
      EventSourceArn: input.eventSourceArn,
      Enabled: input.enabled,
      BatchSize: input.batchSize,
      MaximumBatchingWindowInSeconds: input.maximumBatchingWindowInSeconds,
      ScalingConfig:
        input.maximumConcurrency === undefined
          ? undefined
          : { MaximumConcurrency: input.maximumConcurrency },
      FunctionResponseTypes: input.reportBatchItemFailures
        ? [REPORT_BATCH_ITEM_FAILURES]
        : undefined,
      FilterCriteria:
        filterPatterns.length > 0
          ? { Filters: filterPatterns.map((pattern) => ({ Pattern: pattern })) }
          : undefined,
    }),
  );
  return toEventSourceMapping(created);
}

export async function updateEventSourceMapping(
  context: LambdaContext,
  uuid: string,
  input: UpdateEventSourceMappingInput,
): Promise<EventSourceMapping> {
  const updated = await context.lambda().send(
    new UpdateEventSourceMappingCommand({
      UUID: uuid,
      Enabled: input.enabled,
      BatchSize: input.batchSize,
      MaximumBatchingWindowInSeconds: input.maximumBatchingWindowInSeconds,
      // An empty ScalingConfig is how Lambda turns maximum concurrency off
      ScalingConfig:
        input.maximumConcurrency === undefined
          ? undefined
          : input.maximumConcurrency === null
            ? {}
            : { MaximumConcurrency: input.maximumConcurrency },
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
