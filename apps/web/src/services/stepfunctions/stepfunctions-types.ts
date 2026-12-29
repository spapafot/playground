export type StateMachineType = 'STANDARD' | 'EXPRESS';
export type LogLevel = 'OFF' | 'ALL' | 'ERROR' | 'FATAL';

export interface StateMachineSummary {
  name: string;
  arn: string;
  type: string;
  /** "ACTIVE", or "DELETING" until the last execution of a deleted state machine has ended. */
  status: string;
  createdAt: string | null;
}

export interface StateMachinesOfFunction {
  stateMachines: StateMachineSummary[];
  /** Those that could not be checked, because the KMS key of their definition can't be used. */
  unreadableNames: string[];
}

export interface LoggingSettings {
  level: LogLevel;
  includesExecutionData: boolean;
  /** Can be set while the level is "OFF": Step Functions keeps it. */
  logGroupName: string | null;
}

/** What a user can change in a state machine. */
export interface StateMachineSettings {
  /** The text as the user wrote it, with its layout. */
  definition: string;
  roleArn: string;
  logging: LoggingSettings;
  isTracingEnabled: boolean;
  /** A customer managed key as ARN, ID or alias. Null for the key that AWS owns. */
  kmsKeyId: string | null;
}

export interface StateMachineDetail extends StateMachineSummary, StateMachineSettings {
  tags: Record<string, string>;
}

export interface CreateStateMachineInput extends StateMachineSettings {
  name: string;
  type: StateMachineType;
  tags: Record<string, string>;
  /** Also publishes the first version. */
  publishesVersion: boolean;
}

export interface UpdateStateMachineInput extends Partial<StateMachineSettings> {
  /** The same settings as the form was opened with, so that no other change is lost. */
  loaded?: Partial<StateMachineSettings>;
}

export interface TagsInput {
  tags: Record<string, string>;
  loaded: Record<string, string>;
}

export interface Diagnostic {
  /** "ERROR" or "WARNING". */
  severity: string;
  code: string;
  message: string;
  /** A JSON pointer such as "/States/Pay/Next", or null. */
  location: string | null;
  /** The place in the text, only for a text that is no JSON. */
  line: number | null;
  column: number | null;
}

export interface DefinitionValidation {
  isValid: boolean;
  diagnostics: Diagnostic[];
  /** Whether there are more diagnostics than these. */
  isTruncated: boolean;
}

/** What a new execution role is made for. */
export interface RoleUsage {
  definition: string;
  stateMachineName: string;
  features: Array<'logging' | 'tracing'>;
  /** Empty for the key that AWS owns. */
  kmsKeyId: string;
}

export interface RolePermission {
  service: string;
  actions: string[];
  resources: string[];
  /** False for a call that Playground does not know the permissions of. */
  isGenerated: boolean;
}

export interface Version {
  version: string;
  arn: string;
  description: string;
  createdAt: string | null;
  lastExecutedAt: string | null;
}

export interface VersionDetail extends Omit<Version, 'lastExecutedAt'>, StateMachineSettings {
  type: string;
}

/** Sends a share of the executions, in percent, to a version. */
export interface AliasRoute {
  version: string;
  weight: number;
}

export interface Alias {
  name: string;
  arn: string;
  description: string;
  /** One or two versions whose weights add up to 100. */
  routes: AliasRoute[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreateAliasInput {
  name: string;
  description: string;
  routes: AliasRoute[];
}

export interface UpdateAliasInput {
  description?: string;
  routes?: AliasRoute[];
  /** The routes that the form was opened with. */
  loadedRoutes?: AliasRoute[];
}

export type ExecutionStatus =
  'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'TIMED_OUT' | 'ABORTED' | 'PENDING_REDRIVE';

export interface ExecutionSummary {
  name: string;
  arn: string;
  status: string;
  startedAt: string | null;
  stoppedAt: string | null;
  redriveCount: number;
  version: string | null;
  alias: string | null;
}

export interface ExecutionPage {
  executions: ExecutionSummary[];
  nextToken: string | null;
}

export interface ExecutionDetail extends ExecutionSummary {
  redrivenAt: string | null;
  input: string | null;
  output: string | null;
  error: string | null;
  cause: string | null;
  redriveStatus: string | null;
  redriveStatusReason: string | null;
}

/** The state machine as the execution runs it, which an update of it does not change. */
export interface ExecutionStateMachine {
  definition: string;
  roleArn: string;
}

export interface ExecutionEvent {
  id: number;
  previousEventId: number;
  /** For example "TaskStateEntered". */
  type: string;
  timestamp: string | null;
  /** The members of the event's own details, for example `name` and `input`. */
  details: Record<string, unknown>;
}

export interface EventPage {
  events: ExecutionEvent[];
  nextToken: string | null;
}

export interface StartExecutionInput {
  name?: string;
  input: string;
  /** A version number or an alias. */
  qualifier?: string;
}

export interface StartedExecution {
  name: string;
  arn: string;
}

export interface SyncExecution extends StartedExecution {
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

export interface StopExecutionInput {
  error?: string;
  cause?: string;
}

/** By the name of the state machine: how many executions it has in each status. */
export type ExecutionCounts = Record<string, Partial<Record<ExecutionStatus, number>>>;
