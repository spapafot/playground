import {
  DescribeExecutionCommand,
  type DescribeExecutionCommandOutput,
  DescribeStateMachineForExecutionCommand,
  type ExecutionListItem,
  ExecutionStatus,
  GetExecutionHistoryCommand,
  type HistoryEvent,
  ListExecutionsCommand,
  paginateListExecutions,
  RedriveExecutionCommand,
  StartExecutionCommand,
  StartSyncExecutionCommand,
  StopExecutionCommand,
} from '@aws-sdk/client-sfn';
import { readEach } from '../shared/read-each.js';
import {
  conflictError,
  executionArn,
  lastArnPart,
  qualifierOf,
  stateMachineArn,
  type StepFunctionsContext,
  toIso,
  unlessGone,
} from './stepfunctions-common.js';
import { listStateMachines } from './stepfunctions-service.js';

const EXECUTIONS_PER_PAGE = 1000;
/** Events hold the input and output of each state, so a page of them can be large. */
const EVENTS_PER_PAGE = 500;

const ENDED_STATUSES: ReadonlySet<string> = new Set([
  ExecutionStatus.ABORTED,
  ExecutionStatus.FAILED,
  ExecutionStatus.SUCCEEDED,
  ExecutionStatus.TIMED_OUT,
]);

export interface ExecutionSummaryDto {
  name: string;
  arn: string;
  /** "RUNNING", "SUCCEEDED", "FAILED", "TIMED_OUT", "ABORTED" or "PENDING_REDRIVE". */
  status: string;
  startedAt: string | null;
  stoppedAt: string | null;
  redriveCount: number;
  /** The version and the alias that it was started with. */
  version: string | null;
  alias: string | null;
}

export interface ExecutionPage {
  executions: ExecutionSummaryDto[];
  nextToken: string | null;
}

export interface ExecutionDetailDto extends ExecutionSummaryDto {
  redrivenAt: string | null;
  /** Null when Step Functions left the text out. */
  input: string | null;
  output: string | null;
  error: string | null;
  cause: string | null;
  /** "REDRIVABLE", "NOT_REDRIVABLE" or "REDRIVABLE_BY_MAP_RUN". */
  redriveStatus: string | null;
  redriveStatusReason: string | null;
}

/** The state machine as the execution runs it, which an update of it does not change. */
export interface ExecutionStateMachineDto {
  definition: string;
  roleArn: string;
}

export interface ExecutionEventDto {
  id: number;
  previousEventId: number;
  /** For example "TaskStateEntered". */
  type: string;
  timestamp: string | null;
  /** The members of the event's own details, for example `name` and `input`. */
  details: Record<string, unknown>;
}

export interface EventPage {
  events: ExecutionEventDto[];
  nextToken: string | null;
}

export interface StartExecutionInput {
  name?: string;
  input: string;
  /** A version number or an alias. */
  qualifier?: string;
}

export interface StartedExecutionDto {
  name: string;
  arn: string;
}

export interface SyncExecutionDto extends StartedExecutionDto {
  status: string;
  startedAt: string | null;
  stoppedAt: string | null;
  input: string | null;
  output: string | null;
  error: string | null;
  cause: string | null;
  billedDurationMs: number | null;
  billedMemoryMb: number | null;
}

/** How many executions a state machine has in each status. */
export type ExecutionCounts = Record<string, number>;

function toExecutionSummary(
  execution: ExecutionListItem | DescribeExecutionCommandOutput,
): ExecutionSummaryDto {
  return {
    name: execution.name ?? '',
    arn: execution.executionArn ?? '',
    status: execution.status ?? '',
    startedAt: toIso(execution.startDate),
    stoppedAt: toIso(execution.stopDate),
    redriveCount: execution.redriveCount ?? 0,
    version: qualifierOf(execution.stateMachineVersionArn),
    alias: qualifierOf(execution.stateMachineAliasArn),
  };
}

export async function listExecutions(
  context: StepFunctionsContext,
  name: string,
  {
    status,
    qualifier,
    nextToken,
  }: { status?: ExecutionStatus; qualifier?: string; nextToken?: string },
): Promise<ExecutionPage> {
  const page = await context.sfn().send(
    new ListExecutionsCommand({
      stateMachineArn: await stateMachineArn(context, name, qualifier),
      statusFilter: status,
      maxResults: EXECUTIONS_PER_PAGE,
      nextToken,
    }),
  );
  return {
    executions: (page.executions ?? []).map(toExecutionSummary),
    nextToken: page.nextToken ?? null,
  };
}

/** The counts by the name of each Standard state machine. Express ones keep no executions. */
export async function countExecutions(
  context: StepFunctionsContext,
): Promise<Record<string, ExecutionCounts>> {
  const stateMachines = (await listStateMachines(context)).filter(
    ({ type }) => type === 'STANDARD',
  );
  const counts = await readEach(stateMachines, ({ name, arn }) =>
    unlessGone(async () => {
      const byStatus: ExecutionCounts = Object.fromEntries(
        Object.values(ExecutionStatus).map((status) => [status, 0]),
      );
      const pages = paginateListExecutions(
        { client: context.sfn(), pageSize: EXECUTIONS_PER_PAGE },
        { stateMachineArn: arn },
      );
      for await (const { executions } of pages) {
        for (const { status = '' } of executions ?? []) {
          byStatus[status] = (byStatus[status] ?? 0) + 1;
        }
      }
      return [name, byStatus] as const;
    }),
  );
  return Object.fromEntries(counts.filter((entry) => entry !== null));
}

export async function getExecution(
  context: StepFunctionsContext,
  name: string,
  executionName: string,
): Promise<ExecutionDetailDto> {
  const execution = await context.sfn().send(
    new DescribeExecutionCommand({
      executionArn: await executionArn(context, name, executionName),
    }),
  );
  return {
    ...toExecutionSummary(execution),
    redrivenAt: toIso(execution.redriveDate),
    input: execution.input ?? null,
    output: execution.output ?? null,
    error: execution.error ?? null,
    cause: execution.cause ?? null,
    redriveStatus: execution.redriveStatus ?? null,
    redriveStatusReason: execution.redriveStatusReason ?? null,
  };
}

export async function getExecutionStateMachine(
  context: StepFunctionsContext,
  name: string,
  executionName: string,
): Promise<ExecutionStateMachineDto> {
  const { definition, roleArn } = await context.sfn().send(
    new DescribeStateMachineForExecutionCommand({
      executionArn: await executionArn(context, name, executionName),
    }),
  );
  return { definition: definition ?? '', roleArn: roleArn ?? '' };
}

/** Without the type names that the emulator adds to each structure. */
function withoutTypeNames(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutTypeNames);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== '__type')
      .map(([key, member]) => [key, withoutTypeNames(member)]),
  );
}

export function toExecutionEvent(event: HistoryEvent): ExecutionEventDto {
  // Each type has its details in a member of its own, such as "taskFailedEventDetails"
  const details = Object.entries(event).find(([key]) => key.endsWith('EventDetails'))?.[1];
  return {
    id: event.id ?? 0,
    previousEventId: event.previousEventId ?? 0,
    type: event.type ?? '',
    timestamp: toIso(event.timestamp),
    details: (withoutTypeNames(details) ?? {}) as Record<string, unknown>,
  };
}

/** The events from the start of the execution, page by page. */
export async function listExecutionEvents(
  context: StepFunctionsContext,
  name: string,
  executionName: string,
  nextToken?: string,
): Promise<EventPage> {
  const page = await context.sfn().send(
    new GetExecutionHistoryCommand({
      executionArn: await executionArn(context, name, executionName),
      maxResults: EVENTS_PER_PAGE,
      includeExecutionData: true,
      nextToken,
    }),
  );
  return {
    events: (page.events ?? []).map(toExecutionEvent),
    nextToken: page.nextToken ?? null,
  };
}

/** The status of an execution. Null for a missing one, and for one of an Express state machine. */
async function findStatus(
  context: StepFunctionsContext,
  name: string,
  executionName: string,
): Promise<string | null> {
  try {
    const { status } = await context.sfn().send(
      new DescribeExecutionCommand({
        executionArn: await executionArn(context, name, executionName),
        includedData: 'METADATA_ONLY',
      }),
    );
    return status ?? null;
  } catch {
    // The call that follows fails for the same reason, with an error that fits it
    return null;
  }
}

export async function startExecution(
  context: StepFunctionsContext,
  name: string,
  { name: executionName, input, qualifier }: StartExecutionInput,
): Promise<StartedExecutionDto> {
  // With the name and the input of an execution that runs, Step Functions answers that one
  if (executionName && (await findStatus(context, name, executionName)) !== null) {
    throw conflictError(
      'ExecutionAlreadyExists',
      `An execution with the name ${executionName} already exists.`,
    );
  }
  const { executionArn: arn = '' } = await context.sfn().send(
    new StartExecutionCommand({
      stateMachineArn: await stateMachineArn(context, name, qualifier),
      name: executionName,
      input,
    }),
  );
  return { name: executionName ?? lastArnPart(arn), arn };
}

/** Runs an Express state machine and answers once it has ended. */
export async function startSyncExecution(
  context: StepFunctionsContext,
  name: string,
  { name: executionName, input, qualifier }: StartExecutionInput,
): Promise<SyncExecutionDto> {
  const execution = await context.sfn().send(
    new StartSyncExecutionCommand({
      stateMachineArn: await stateMachineArn(context, name, qualifier),
      name: executionName,
      input,
    }),
  );
  return {
    name: execution.name ?? '',
    arn: execution.executionArn ?? '',
    status: execution.status ?? '',
    startedAt: toIso(execution.startDate),
    stoppedAt: toIso(execution.stopDate),
    input: execution.input ?? null,
    output: execution.output ?? null,
    error: execution.error ?? null,
    cause: execution.cause ?? null,
    billedDurationMs: execution.billingDetails?.billedDurationInMilliseconds ?? null,
    billedMemoryMb: execution.billingDetails?.billedMemoryUsedInMB ?? null,
  };
}

export async function stopExecution(
  context: StepFunctionsContext,
  name: string,
  executionName: string,
  { error, cause }: { error?: string; cause?: string },
): Promise<void> {
  // Step Functions accepts the stop of an execution that has ended, and changes nothing
  const status = await findStatus(context, name, executionName);
  if (status !== null && ENDED_STATUSES.has(status)) {
    throw conflictError(
      'ExecutionNotRunning',
      `The execution ${executionName} ended before it was stopped, with the status ${status}.`,
    );
  }
  await context.sfn().send(
    new StopExecutionCommand({
      executionArn: await executionArn(context, name, executionName),
      error: error || undefined,
      cause: cause || undefined,
    }),
  );
}

export async function redriveExecution(
  context: StepFunctionsContext,
  name: string,
  executionName: string,
): Promise<void> {
  await context.sfn().send(
    new RedriveExecutionCommand({
      executionArn: await executionArn(context, name, executionName),
    }),
  );
}
