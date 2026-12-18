import {
  GetDurableExecutionCommand,
  GetDurableExecutionHistoryCommand,
  ListDurableExecutionsByFunctionCommand,
  StopDurableExecutionCommand,
  type ErrorObject,
  type Event,
  type EventError,
  type Execution,
  type ExecutionStatus,
} from '@aws-sdk/client-lambda';
import { apiError } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

/** The list keeps the newest executions; older ones stay reachable by name. */
const MAX_LISTED_EXECUTIONS = 500;
const MAX_HISTORY_EVENTS = 1000;
const PAGE_SIZE = 100;
/** "...:function:<name>[:<qualifier>]/durable-execution/<execution name>/<id>" */
const EXECUTION_ARN_PATTERN =
  /^arn:aws[\w-]*:lambda:[a-z0-9-]+:\d{12}:function:([\w-]+)(?::([\w$-]+))?\/durable-execution\/[^/]+\/[^/]+$/;

export interface DurableExecutionSummary {
  arn: string;
  name: string;
  status: string;
  /** The version the execution runs, from its ARN: "$LATEST" or a number. */
  version: string | null;
  startedAt: string | null;
  endedAt: string | null;
}

export interface DurableExecutionError {
  type: string | null;
  message: string | null;
  data: string | null;
  stackTrace: string[];
}

export interface DurableExecutionDetail extends DurableExecutionSummary {
  functionArn: string | null;
  input: string | null;
  result: string | null;
  error: DurableExecutionError | null;
  executionTimeout: number | null;
  retentionPeriodInDays: number | null;
}

export interface DurableExecutionEvent {
  eventId: number | null;
  eventType: string;
  subType: string | null;
  /** The step, wait or callback the event belongs to. */
  operationId: string | null;
  parentId: string | null;
  name: string | null;
  timestamp: string | null;
  input: string | null;
  result: string | null;
  error: DurableExecutionError | null;
  waitSeconds: number | null;
  scheduledEndAt: string | null;
  attempt: number | null;
}

/** The details object of an event and the fields Playground reads from any of them. */
interface EventDetails {
  Input?: { Payload?: string };
  Result?: { Payload?: string };
  Error?: EventError;
  Duration?: number;
  ScheduledEndTimestamp?: Date;
  RetryDetails?: { CurrentAttempt?: number };
}

/** Refuses an ARN of another function, so a URL cannot reach executions through a wrong name. */
export function assertExecutionOf(functionName: string, executionArn: string): void {
  const match = EXECUTION_ARN_PATTERN.exec(executionArn);
  if (match?.[1] !== functionName) {
    throw apiError(
      'ResourceNotFoundException',
      404,
      `Durable execution not found for function ${functionName}: ${executionArn}`,
    );
  }
}

function versionOf(executionArn: string): string | null {
  return EXECUTION_ARN_PATTERN.exec(executionArn)?.[2] ?? null;
}

function toIso(value: Date | undefined): string | null {
  return value ? value.toISOString() : null;
}

function toError(error: ErrorObject | undefined): DurableExecutionError | null {
  if (!error || (!error.ErrorType && !error.ErrorMessage && !error.ErrorData)) return null;
  return {
    type: error.ErrorType ?? null,
    message: error.ErrorMessage ?? null,
    data: error.ErrorData ?? null,
    stackTrace: error.StackTrace ?? [],
  };
}

function toSummary(execution: Execution): DurableExecutionSummary {
  const arn = execution.DurableExecutionArn ?? '';
  return {
    arn,
    name: execution.DurableExecutionName ?? '',
    status: execution.Status ?? 'UNKNOWN',
    version: versionOf(arn),
    startedAt: toIso(execution.StartTimestamp),
    endedAt: toIso(execution.EndTimestamp),
  };
}

/** Every event type carries its own "<Type>Details" object; at most one is set. */
function detailsOf(event: Event): EventDetails {
  const entry = Object.entries(event).find(
    ([key, value]) => key.endsWith('Details') && value !== undefined,
  );
  return (entry?.[1] ?? {}) as EventDetails;
}

function toEvent(event: Event): DurableExecutionEvent {
  const details = detailsOf(event);
  return {
    eventId: event.EventId ?? null,
    eventType: event.EventType ?? 'Unknown',
    subType: event.SubType ?? null,
    operationId: event.Id ?? null,
    parentId: event.ParentId ?? null,
    name: event.Name ?? null,
    timestamp: toIso(event.EventTimestamp),
    input: details.Input?.Payload ?? null,
    result: details.Result?.Payload ?? null,
    error: toError(details.Error?.Payload),
    waitSeconds: details.Duration ?? null,
    scheduledEndAt: toIso(details.ScheduledEndTimestamp),
    attempt: details.RetryDetails?.CurrentAttempt ?? null,
  };
}

export async function listDurableExecutions(
  context: LambdaContext,
  functionName: string,
  status?: ExecutionStatus,
): Promise<DurableExecutionSummary[]> {
  const executions: DurableExecutionSummary[] = [];
  let marker: string | undefined;
  do {
    const page = await context.lambda().send(
      new ListDurableExecutionsByFunctionCommand({
        FunctionName: functionName,
        // The API takes one status at a time
        Statuses: status ? [status] : undefined,
        MaxItems: PAGE_SIZE,
        Marker: marker,
      }),
    );
    executions.push(...(page.DurableExecutions ?? []).map(toSummary));
    marker = page.NextMarker;
  } while (marker && executions.length < MAX_LISTED_EXECUTIONS);
  return executions.slice(0, MAX_LISTED_EXECUTIONS);
}

export async function getDurableExecution(
  context: LambdaContext,
  functionName: string,
  executionArn: string,
): Promise<DurableExecutionDetail> {
  assertExecutionOf(functionName, executionArn);
  const execution = await context
    .lambda()
    .send(new GetDurableExecutionCommand({ DurableExecutionArn: executionArn }));
  return {
    ...toSummary(execution),
    // The execution's own version field is more precise than the ARN for alias invocations
    version: execution.Version ?? versionOf(executionArn),
    functionArn: execution.FunctionArn ?? null,
    input: execution.InputPayload ?? null,
    result: execution.Result ?? null,
    error: toError(execution.Error),
    executionTimeout: execution.DurableConfig?.ExecutionTimeout ?? null,
    retentionPeriodInDays: execution.DurableConfig?.RetentionPeriodInDays ?? null,
  };
}

export async function getDurableExecutionHistory(
  context: LambdaContext,
  functionName: string,
  executionArn: string,
): Promise<DurableExecutionEvent[]> {
  assertExecutionOf(functionName, executionArn);
  const events: DurableExecutionEvent[] = [];
  let marker: string | undefined;
  do {
    const page = await context.lambda().send(
      new GetDurableExecutionHistoryCommand({
        DurableExecutionArn: executionArn,
        IncludeExecutionData: true,
        MaxItems: PAGE_SIZE,
        Marker: marker,
      }),
    );
    events.push(...(page.Events ?? []).map(toEvent));
    marker = page.NextMarker;
  } while (marker && events.length < MAX_HISTORY_EVENTS);
  return events.slice(0, MAX_HISTORY_EVENTS);
}

export async function stopDurableExecution(
  context: LambdaContext,
  functionName: string,
  executionArn: string,
): Promise<void> {
  assertExecutionOf(functionName, executionArn);
  await context
    .lambda()
    .send(new StopDurableExecutionCommand({ DurableExecutionArn: executionArn }));
}
