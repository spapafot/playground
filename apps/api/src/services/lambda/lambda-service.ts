import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import {
  type CloudWatchLogsClient,
  FilterLogEventsCommand,
  type FilteredLogEvent,
} from '@aws-sdk/client-cloudwatch-logs';
import type { IAMClient } from '@aws-sdk/client-iam';
import {
  AddPermissionCommand,
  type AliasConfiguration,
  CreateAliasCommand,
  CreateEventSourceMappingCommand,
  CreateFunctionCommand,
  CreateFunctionUrlConfigCommand,
  DeleteAliasCommand,
  DeleteEventSourceMappingCommand,
  DeleteFunctionCommand,
  DeleteFunctionUrlConfigCommand,
  type EventSourceMappingConfiguration,
  type FunctionConfiguration as LambdaFunctionConfiguration,
  type FunctionUrlConfig as LambdaFunctionUrlConfig,
  GetAliasCommand,
  GetFunctionCommand,
  GetFunctionConfigurationCommand,
  GetFunctionUrlConfigCommand,
  GetPolicyCommand,
  InvokeCommand,
  type LambdaClient,
  PublishVersionCommand,
  RemovePermissionCommand,
  UpdateAliasCommand,
  UpdateEventSourceMappingCommand,
  UpdateFunctionCodeCommand,
  UpdateFunctionConfigurationCommand,
  UpdateFunctionUrlConfigCommand,
  paginateListAliases,
  paginateListEventSourceMappings,
  paginateListFunctions,
  paginateListVersionsByFunction,
} from '@aws-sdk/client-lambda';
import { ArchiveTooLargeError } from './archive-download.js';
import {
  buildArchive,
  type CodeFile,
  type FileChange,
  type OmittedFile,
  readArchive,
  replaceFiles,
} from './code-archive.js';
import { type SupportedRuntime, starterCodeFor } from './default-code.js';
import { createBasicExecutionRole, deleteBasicExecutionRole } from './execution-role.js';
import { getFunctionMetrics, type MetricSeries, type MetricWindow } from './function-metrics.js';
import { findReport, type InvocationReport, parseReportLine } from './invocation-report.js';

const LATEST_VERSION = '$LATEST';
const LOG_GROUP_PREFIX = '/aws/lambda/';
const DEFAULT_POLL_INTERVAL_MS = 250;
const DEFAULT_WAIT_TIMEOUT_MS = 20_000;
const PERCENT = 100;
/** How many recent invocations the Monitor tab lists, like the console's log widget. */
const MAX_RECENT_INVOCATIONS = 50;
const MAX_REPORT_PAGES = 10;
const REPORT_FILTER_PATTERN = 'REPORT RequestId';
const REPORT_BATCH_ITEM_FAILURES = 'ReportBatchItemFailures';
const FUNCTION_URL_PUBLIC_STATEMENT_ID = 'FunctionURLAllowPublicAccess';

export type Architecture = 'x86_64' | 'arm64';
export type InvocationType = 'RequestResponse' | 'Event';
export type FunctionUrlAuthType = 'NONE' | 'AWS_IAM';
export type FunctionUrlInvokeMode = 'BUFFERED' | 'RESPONSE_STREAM';

export interface FunctionSummary {
  functionName: string;
  functionArn: string;
  /** Null for container image functions. */
  runtime: string | null;
  description: string;
  packageType: string;
  /** ISO 8601. */
  lastModified: string | null;
  handler: string | null;
  architectures: string[];
  memorySize: number;
  timeout: number;
  codeSize: number;
  role: string;
}

export interface FunctionConfiguration extends FunctionSummary {
  /** "$LATEST" or a published version number. */
  version: string;
  codeSha256: string;
  ephemeralStorageSize: number;
  environment: Record<string, string>;
  state: string | null;
  stateReason: string | null;
  lastUpdateStatus: string | null;
  lastUpdateStatusReason: string | null;
  revisionId: string | null;
  logGroup: string;
  logFormat: string | null;
  snapStart: string | null;
}

export interface FunctionDetail extends FunctionConfiguration {
  /** Null when the function has no URL, and for published versions. */
  functionUrl: string | null;
}

export interface FunctionCode {
  files: CodeFile[];
  omittedFiles: OmittedFile[];
  /** False when the package could not be opened, for example because it is too large. */
  editable: boolean;
  /** Why the files are missing when editable is false. */
  unavailableReason: string | null;
}

export interface InvocationResult {
  statusCode: number;
  /** "Unhandled" or "Handled" when the function threw; the payload then holds the error. */
  functionError: string | null;
  payload: string;
  /** The last 4 KB of the execution log; null for asynchronous invocations. */
  logTail: string | null;
  executedVersion: string | null;
  requestId: string | null;
  report: InvocationReport | null;
}

export type PermissionPrincipalType = 'service' | 'account';

/** A statement in the terms of the Add permissions form, which can add it again unchanged. */
export interface EditablePermission {
  principalType: PermissionPrincipalType;
  /** A service principal, or an account root or IAM ARN as Lambda stores account IDs. */
  principal: string;
  action: string;
  sourceArn: string | null;
  sourceAccount: string | null;
}

export interface PolicyStatement {
  sid: string;
  effect: string;
  principal: string;
  action: string;
  resource: string;
  /** The Condition block as JSON text, or null. */
  condition: string | null;
  /** Null when the statement holds more than the Add permissions form can add again. */
  editable: EditablePermission | null;
}

export interface FunctionPolicy {
  /** The policy document as returned by GetPolicy, or null when the policy is empty. */
  document: string | null;
  statements: PolicyStatement[];
  revisionId: string | null;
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
}

export interface FunctionAlias {
  name: string;
  aliasArn: string;
  functionVersion: string;
  description: string;
  /** Extra version and its share of the traffic in percent, for weighted aliases. */
  additionalVersionWeights: Record<string, number>;
  revisionId: string | null;
}

export interface FunctionUrlConfig {
  functionUrl: string;
  authType: string;
  invokeMode: string | null;
  creationTime: string | null;
  lastModifiedTime: string | null;
  cors: {
    allowOrigins: string[];
    allowMethods: string[];
    allowHeaders: string[];
    exposeHeaders: string[];
    allowCredentials: boolean;
    maxAge: number | null;
  } | null;
}

export interface RecentInvocation {
  timestamp: string | null;
  logStreamName: string | null;
  requestId: string;
  durationMs: number | null;
  billedDurationMs: number | null;
  memorySizeMb: number | null;
  maxMemoryUsedMb: number | null;
}

export type ExecutionRoleInput = { type: 'create' } | { type: 'existing'; roleArn: string };

export interface CreateFunctionInput {
  functionName: string;
  runtime: SupportedRuntime;
  architecture: Architecture;
  executionRole: ExecutionRoleInput;
}

export interface UpdateConfigurationInput {
  description?: string;
  memorySize?: number;
  timeout?: number;
  ephemeralStorageSize?: number;
  role?: string;
  environment?: Record<string, string>;
  runtime?: SupportedRuntime;
  handler?: string;
}

export interface InvokeInput {
  payload: string;
  invocationType: InvocationType;
  qualifier?: string;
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

export interface AliasInput {
  functionVersion: string;
  description?: string;
  /** A second version and the percentage of invocations it receives. */
  additionalVersion?: { version: string; weight: number };
}

export interface CreateAliasInput extends AliasInput {
  name: string;
}

export interface FunctionUrlInput {
  authType: FunctionUrlAuthType;
  invokeMode?: FunctionUrlInvokeMode;
}

/** One AddPermission call; the statement ID comes from the route when a statement is edited. */
export interface PermissionFields {
  principal: string;
  action: string;
  sourceArn?: string;
  sourceAccount?: string;
}

export interface AddPermissionInput extends PermissionFields {
  statementId: string;
}

export interface LambdaServiceDependencies {
  getLambdaClient: () => LambdaClient;
  getIamClient: () => IAMClient;
  getLogsClient: () => CloudWatchLogsClient;
  getCloudWatchClient: () => CloudWatchClient;
  /** Fetches a deployment package from the Code.Location URL of GetFunction. */
  downloadArchive: (location: string) => Promise<Uint8Array>;
  region: string;
  /** Delay between state checks while a function is being created or updated. */
  pollIntervalMs?: number;
  waitTimeoutMs?: number;
}

/** An error the API error mapper passes on with this status and name. */
function apiError(name: string, status: number, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: status } });
}

function isAwsError(error: unknown, name: string): boolean {
  return error instanceof Error && error.name === name;
}

/** Lambda writes "2026-11-14T17:12:16.268+0000", which is not ISO 8601 as Date expects it. */
export function normalizeLambdaDate(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(value.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function toFunctionSummary(configuration: LambdaFunctionConfiguration): FunctionSummary {
  return {
    functionName: configuration.FunctionName ?? '',
    functionArn: configuration.FunctionArn ?? '',
    runtime: configuration.Runtime ?? null,
    description: configuration.Description ?? '',
    packageType: configuration.PackageType ?? 'Zip',
    lastModified: normalizeLambdaDate(configuration.LastModified),
    handler: configuration.Handler ?? null,
    architectures: configuration.Architectures ?? [],
    memorySize: configuration.MemorySize ?? 0,
    timeout: configuration.Timeout ?? 0,
    codeSize: configuration.CodeSize ?? 0,
    role: configuration.Role ?? '',
  };
}

export function toFunctionConfiguration(
  configuration: LambdaFunctionConfiguration,
): FunctionConfiguration {
  const summary = toFunctionSummary(configuration);
  return {
    ...summary,
    version: configuration.Version ?? LATEST_VERSION,
    codeSha256: configuration.CodeSha256 ?? '',
    ephemeralStorageSize: configuration.EphemeralStorage?.Size ?? 0,
    environment: configuration.Environment?.Variables ?? {},
    state: configuration.State ?? null,
    stateReason: configuration.StateReason ?? null,
    lastUpdateStatus: configuration.LastUpdateStatus ?? null,
    lastUpdateStatusReason: configuration.LastUpdateStatusReason ?? null,
    revisionId: configuration.RevisionId ?? null,
    logGroup: configuration.LoggingConfig?.LogGroup ?? `${LOG_GROUP_PREFIX}${summary.functionName}`,
    logFormat: configuration.LoggingConfig?.LogFormat ?? null,
    snapStart: configuration.SnapStart?.ApplyOn ?? null,
  };
}

function principalText(principal: unknown): string {
  if (typeof principal === 'string') return principal;
  if (typeof principal !== 'object' || principal === null) return '';
  return Object.values(principal)
    .flatMap((value: unknown) => (Array.isArray(value) ? value : [value]))
    .map(String)
    .join(', ');
}

function listText(value: unknown): string {
  return Array.isArray(value) ? value.map(String).join(', ') : String(value ?? '');
}

interface RawStatement {
  Sid?: unknown;
  Effect?: unknown;
  Principal?: unknown;
  Action?: unknown;
  Resource?: unknown;
  Condition?: unknown;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The single string value of a one-key object, such as {"Service": "sns.amazonaws.com"}. */
function onlyEntry(value: unknown): [string, string] | null {
  if (!isPlainObject(value)) return null;
  const entries = Object.entries(value);
  const [entry] = entries;
  if (entries.length !== 1 || !entry || typeof entry[1] !== 'string') return null;
  return [entry[0], entry[1]];
}

const PRINCIPAL_TYPES = new Map<string, PermissionPrincipalType>([
  ['Service', 'service'],
  ['AWS', 'account'],
]);
// The only action Add permissions offers, so the only one an edit can keep
const INVOKE_ACTION = 'lambda:InvokeFunction';
const SOURCE_ARN_OPERATORS = new Set(['ArnLike', 'ArnEquals']);
const SOURCE_ARN_KEY = 'AWS:SourceArn';
const SOURCE_ACCOUNT_OPERATOR = 'StringEquals';
const SOURCE_ACCOUNT_KEY = 'AWS:SourceAccount';

/**
 * Reads the conditions AddPermission writes for SourceArn and SourceAccount. Any other
 * condition makes the statement one the form cannot add again, so it answers null.
 */
function readSourceConditions(
  condition: unknown,
): { sourceArn: string | null; sourceAccount: string | null } | null {
  const sources = { sourceArn: null as string | null, sourceAccount: null as string | null };
  if (condition === undefined) return sources;
  if (!isPlainObject(condition)) return null;
  for (const [operator, block] of Object.entries(condition)) {
    const entry = onlyEntry(block);
    if (!entry) return null;
    const [key, value] = entry;
    if (SOURCE_ARN_OPERATORS.has(operator) && key === SOURCE_ARN_KEY && !sources.sourceArn) {
      sources.sourceArn = value;
    } else if (operator === SOURCE_ACCOUNT_OPERATOR && key === SOURCE_ACCOUNT_KEY) {
      sources.sourceAccount = value;
    } else {
      return null;
    }
  }
  return sources;
}

function toEditablePermission(statement: RawStatement): EditablePermission | null {
  const principal = onlyEntry(statement.Principal);
  const principalType = principal ? PRINCIPAL_TYPES.get(principal[0]) : undefined;
  if (!principal || !principalType) return null;
  if (statement.Effect !== 'Allow' || statement.Action !== INVOKE_ACTION) return null;
  const sources = readSourceConditions(statement.Condition);
  if (!sources) return null;
  return { principalType, principal: principal[1], action: INVOKE_ACTION, ...sources };
}

function toPolicyStatement(statement: RawStatement): PolicyStatement {
  return {
    sid: String(statement.Sid ?? ''),
    effect: String(statement.Effect ?? ''),
    principal: principalText(statement.Principal),
    action: listText(statement.Action),
    resource: listText(statement.Resource),
    condition: statement.Condition ? JSON.stringify(statement.Condition) : null,
    editable: toEditablePermission(statement),
  };
}

export function toPolicyStatements(document: string): PolicyStatement[] {
  const parsed = JSON.parse(document) as { Statement?: RawStatement | RawStatement[] };
  const statements = Array.isArray(parsed.Statement)
    ? parsed.Statement
    : parsed.Statement
      ? [parsed.Statement]
      : [];
  return statements.map(toPolicyStatement);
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

export function toFunctionAlias(alias: AliasConfiguration): FunctionAlias {
  const weights = alias.RoutingConfig?.AdditionalVersionWeights ?? {};
  return {
    name: alias.Name ?? '',
    aliasArn: alias.AliasArn ?? '',
    functionVersion: alias.FunctionVersion ?? '',
    description: alias.Description ?? '',
    additionalVersionWeights: Object.fromEntries(
      Object.entries(weights).map(([version, weight]) => [version, Math.round(weight * PERCENT)]),
    ),
    revisionId: alias.RevisionId ?? null,
  };
}

export function toFunctionUrlConfig(config: LambdaFunctionUrlConfig): FunctionUrlConfig {
  const cors = config.Cors;
  return {
    functionUrl: config.FunctionUrl ?? '',
    authType: config.AuthType ?? '',
    invokeMode: config.InvokeMode ?? null,
    creationTime: normalizeLambdaDate(config.CreationTime),
    lastModifiedTime: normalizeLambdaDate(config.LastModifiedTime),
    cors: cors
      ? {
          allowOrigins: cors.AllowOrigins ?? [],
          allowMethods: cors.AllowMethods ?? [],
          allowHeaders: cors.AllowHeaders ?? [],
          exposeHeaders: cors.ExposeHeaders ?? [],
          allowCredentials: cors.AllowCredentials ?? false,
          maxAge: cors.MaxAge ?? null,
        }
      : null,
  };
}

export function toRecentInvocation(event: FilteredLogEvent): RecentInvocation | null {
  const report = event.message ? parseReportLine(event.message) : null;
  if (!report) return null;
  return {
    timestamp: event.timestamp === undefined ? null : new Date(event.timestamp).toISOString(),
    logStreamName: event.logStreamName ?? null,
    requestId: report.requestId,
    durationMs: report.durationMs,
    billedDurationMs: report.billedDurationMs,
    memorySizeMb: report.memorySizeMb,
    maxMemoryUsedMb: report.maxMemoryUsedMb,
  };
}

function decodePayload(payload: Uint8Array | undefined): string {
  return payload ? Buffer.from(payload).toString('utf8') : '';
}

function decodeLogResult(logResult: string | undefined): string | null {
  return logResult ? Buffer.from(logResult, 'base64').toString('utf8') : null;
}

function routingConfig(additionalVersion: AliasInput['additionalVersion']) {
  if (!additionalVersion) return { AdditionalVersionWeights: {} };
  return {
    AdditionalVersionWeights: { [additionalVersion.version]: additionalVersion.weight / PERCENT },
  };
}

export function createLambdaService(dependencies: LambdaServiceDependencies) {
  const {
    getLambdaClient,
    getIamClient,
    getLogsClient,
    getCloudWatchClient,
    downloadArchive,
    region,
    pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
    waitTimeoutMs = DEFAULT_WAIT_TIMEOUT_MS,
  } = dependencies;

  const sleep = (milliseconds: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

  async function getConfiguration(
    functionName: string,
    qualifier?: string,
  ): Promise<LambdaFunctionConfiguration> {
    return getLambdaClient().send(
      new GetFunctionConfigurationCommand({ FunctionName: functionName, Qualifier: qualifier }),
    );
  }

  /**
   * The emulator keeps a new function "Pending" and an update "InProgress" for a few seconds,
   * and refuses invocations and further updates meanwhile with ResourceConflictException.
   * Waiting here means the next request from the console works.
   */
  async function waitUntilReady(functionName: string): Promise<LambdaFunctionConfiguration> {
    const deadline = Date.now() + waitTimeoutMs;
    for (;;) {
      const configuration = await getConfiguration(functionName);
      const isBusy =
        configuration.State === 'Pending' || configuration.LastUpdateStatus === 'InProgress';
      if (!isBusy || Date.now() >= deadline) return configuration;
      await sleep(pollIntervalMs);
    }
  }

  async function getFunctionUrl(functionName: string): Promise<string | null> {
    try {
      const config = await getLambdaClient().send(
        new GetFunctionUrlConfigCommand({ FunctionName: functionName }),
      );
      return config.FunctionUrl ?? null;
    } catch (error) {
      if (isAwsError(error, 'ResourceNotFoundException')) return null;
      throw error;
    }
  }

  async function functionExists(functionName: string): Promise<boolean> {
    try {
      await getConfiguration(functionName);
      return true;
    } catch (error) {
      if (isAwsError(error, 'ResourceNotFoundException')) return false;
      throw error;
    }
  }

  async function listFunctions(): Promise<FunctionSummary[]> {
    const functions: FunctionSummary[] = [];
    for await (const page of paginateListFunctions({ client: getLambdaClient() }, {})) {
      functions.push(...(page.Functions ?? []).map(toFunctionSummary));
    }
    return functions;
  }

  async function countFunctions(): Promise<number> {
    return (await listFunctions()).length;
  }

  async function getFunction(functionName: string, qualifier?: string): Promise<FunctionDetail> {
    const configuration = await getConfiguration(functionName, qualifier);
    const isPublishedVersion = qualifier !== undefined && qualifier !== LATEST_VERSION;
    return {
      ...toFunctionConfiguration(configuration),
      functionUrl: isPublishedVersion ? null : await getFunctionUrl(functionName),
    };
  }

  async function createFunction(input: CreateFunctionInput): Promise<FunctionDetail> {
    // Checked first so a taken name does not leave a new role behind
    if (await functionExists(input.functionName)) {
      throw apiError(
        'ResourceConflictException',
        409,
        `A function named ${input.functionName} already exists.`,
      );
    }
    const createdRole =
      input.executionRole.type === 'create'
        ? await createBasicExecutionRole(getIamClient(), region, input.functionName)
        : undefined;
    const roleArn =
      input.executionRole.type === 'existing' ? input.executionRole.roleArn : createdRole?.roleArn;
    const starter = starterCodeFor(input.runtime);

    try {
      await getLambdaClient().send(
        new CreateFunctionCommand({
          FunctionName: input.functionName,
          Runtime: input.runtime,
          Role: roleArn,
          Handler: starter.handler,
          Architectures: [input.architecture],
          Code: { ZipFile: buildArchive(starter.files) },
          PackageType: 'Zip',
        }),
      );
    } catch (error) {
      if (createdRole) {
        await deleteBasicExecutionRole(getIamClient(), createdRole).catch(() => undefined);
      }
      throw error;
    }
    await waitUntilReady(input.functionName);
    return getFunction(input.functionName);
  }

  async function deleteFunction(functionName: string, qualifier?: string): Promise<void> {
    await getLambdaClient().send(
      new DeleteFunctionCommand({ FunctionName: functionName, Qualifier: qualifier }),
    );
  }

  async function downloadFunctionArchive(
    functionName: string,
    qualifier?: string,
  ): Promise<Uint8Array> {
    const response = await getLambdaClient().send(
      new GetFunctionCommand({ FunctionName: functionName, Qualifier: qualifier }),
    );
    const location = response.Code?.Location;
    if (!location) {
      throw apiError(
        'CodeLocationUnavailable',
        400,
        'The emulator did not return a location for the function code.',
      );
    }
    return downloadArchive(location);
  }

  async function getFunctionCode(functionName: string, qualifier?: string): Promise<FunctionCode> {
    try {
      const archive = await downloadFunctionArchive(functionName, qualifier);
      return { ...readArchive(archive), editable: true, unavailableReason: null };
    } catch (error) {
      if (!(error instanceof ArchiveTooLargeError)) throw error;
      return { files: [], omittedFiles: [], editable: false, unavailableReason: error.message };
    }
  }

  async function deployFunctionCode(
    functionName: string,
    changes: FileChange[],
  ): Promise<FunctionDetail> {
    await waitUntilReady(functionName);
    const archive = await downloadFunctionArchive(functionName);
    await getLambdaClient().send(
      new UpdateFunctionCodeCommand({
        FunctionName: functionName,
        ZipFile: replaceFiles(archive, changes),
      }),
    );
    await waitUntilReady(functionName);
    return getFunction(functionName);
  }

  async function updateConfiguration(
    functionName: string,
    input: UpdateConfigurationInput,
  ): Promise<FunctionDetail> {
    await waitUntilReady(functionName);
    await getLambdaClient().send(
      new UpdateFunctionConfigurationCommand({
        FunctionName: functionName,
        Description: input.description,
        MemorySize: input.memorySize,
        Timeout: input.timeout,
        EphemeralStorage:
          input.ephemeralStorageSize === undefined
            ? undefined
            : { Size: input.ephemeralStorageSize },
        Role: input.role,
        Environment: input.environment === undefined ? undefined : { Variables: input.environment },
        Runtime: input.runtime,
        Handler: input.handler,
      }),
    );
    await waitUntilReady(functionName);
    return getFunction(functionName);
  }

  async function invokeFunction(
    functionName: string,
    input: InvokeInput,
  ): Promise<InvocationResult> {
    const isSynchronous = input.invocationType === 'RequestResponse';
    const response = await getLambdaClient().send(
      new InvokeCommand({
        FunctionName: functionName,
        Qualifier: input.qualifier,
        InvocationType: input.invocationType,
        Payload: Buffer.from(input.payload, 'utf8'),
        LogType: isSynchronous ? 'Tail' : undefined,
      }),
    );
    const logTail = decodeLogResult(response.LogResult);
    const report = logTail ? findReport(logTail) : null;
    return {
      statusCode: response.StatusCode ?? 0,
      functionError: response.FunctionError ?? null,
      payload: decodePayload(response.Payload),
      logTail,
      executedVersion: response.ExecutedVersion ?? null,
      requestId: report?.requestId ?? response.$metadata.requestId ?? null,
      report,
    };
  }

  async function getPolicy(functionName: string, qualifier?: string): Promise<FunctionPolicy> {
    try {
      const response = await getLambdaClient().send(
        new GetPolicyCommand({ FunctionName: functionName, Qualifier: qualifier }),
      );
      const document = response.Policy ?? null;
      return {
        document,
        statements: document ? toPolicyStatements(document) : [],
        revisionId: response.RevisionId ?? null,
      };
    } catch (error) {
      // GetPolicy answers 404 for a function whose resource-based policy is empty
      if (!isAwsError(error, 'ResourceNotFoundException')) throw error;
      await getConfiguration(functionName, qualifier);
      return { document: null, statements: [], revisionId: null };
    }
  }

  async function removePermission(functionName: string, statementId: string): Promise<void> {
    await getLambdaClient().send(
      new RemovePermissionCommand({ FunctionName: functionName, StatementId: statementId }),
    );
  }

  /**
   * Adds one resource-based policy statement as the user entered it. Unlike the shared
   * grantInvokePermission, a taken statement ID is not swallowed: it answers 409.
   */
  async function addPermission(
    functionName: string,
    input: AddPermissionInput,
  ): Promise<PolicyStatement> {
    const response = await getLambdaClient().send(
      new AddPermissionCommand({
        FunctionName: functionName,
        StatementId: input.statementId,
        Action: input.action,
        Principal: input.principal,
        SourceArn: input.sourceArn,
        SourceAccount: input.sourceAccount,
      }),
    );
    if (response.Statement) {
      return toPolicyStatement(JSON.parse(response.Statement) as RawStatement);
    }
    const { statements } = await getPolicy(functionName);
    const added = statements.find((statement) => statement.sid === input.statementId);
    if (!added) {
      throw apiError('ResourceNotFoundException', 404, 'The added statement is missing.');
    }
    return added;
  }

  /**
   * Lambda cannot change a statement, so an edit removes it and adds it again under the same
   * ID. Only statements the form can rebuild are edited, so a refused change puts the old one
   * back instead of losing it.
   */
  async function replacePermission(
    functionName: string,
    statementId: string,
    fields: PermissionFields,
  ): Promise<PolicyStatement> {
    const { statements } = await getPolicy(functionName);
    const existing = statements.find((statement) => statement.sid === statementId)?.editable;
    if (existing === undefined) {
      throw apiError(
        'ResourceNotFoundException',
        404,
        `Statement ${statementId} is not found in resource policy.`,
      );
    }
    if (existing === null) {
      throw apiError(
        'StatementNotEditable',
        400,
        `Statement ${statementId} has settings that Add permissions cannot set. Delete it and add a new one instead.`,
      );
    }
    await removePermission(functionName, statementId);
    try {
      return await addPermission(functionName, { ...fields, statementId });
    } catch (error) {
      await addPermission(functionName, {
        statementId,
        principal: existing.principal,
        action: existing.action,
        sourceArn: existing.sourceArn ?? undefined,
        sourceAccount: existing.sourceAccount ?? undefined,
      }).catch(() => undefined);
      throw error;
    }
  }

  async function listMappings(filter: {
    FunctionName?: string;
    EventSourceArn?: string;
  }): Promise<EventSourceMapping[]> {
    const mappings: EventSourceMapping[] = [];
    const paginator = paginateListEventSourceMappings({ client: getLambdaClient() }, filter);
    for await (const page of paginator) {
      mappings.push(...(page.EventSourceMappings ?? []).map(toEventSourceMapping));
    }
    return mappings;
  }

  async function listEventSourceMappings(functionName: string): Promise<EventSourceMapping[]> {
    return listMappings({ FunctionName: functionName });
  }

  /** The triggers of every function that reads from one source, for example a queue's. */
  async function listEventSourceMappingsForSource(
    eventSourceArn: string,
  ): Promise<EventSourceMapping[]> {
    return listMappings({ EventSourceArn: eventSourceArn });
  }

  async function createEventSourceMapping(
    functionName: string,
    input: CreateEventSourceMappingInput,
  ): Promise<EventSourceMapping> {
    const filterPatterns = input.filterPatterns ?? [];
    const created = await getLambdaClient().send(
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

  async function updateEventSourceMapping(
    uuid: string,
    input: UpdateEventSourceMappingInput,
  ): Promise<EventSourceMapping> {
    const updated = await getLambdaClient().send(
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

  async function deleteEventSourceMapping(uuid: string): Promise<void> {
    await getLambdaClient().send(new DeleteEventSourceMappingCommand({ UUID: uuid }));
  }

  async function listVersions(functionName: string): Promise<FunctionConfiguration[]> {
    const versions: FunctionConfiguration[] = [];
    const paginator = paginateListVersionsByFunction(
      { client: getLambdaClient() },
      { FunctionName: functionName },
    );
    for await (const page of paginator) {
      for (const version of page.Versions ?? []) {
        if (version.Version !== LATEST_VERSION) versions.push(toFunctionConfiguration(version));
      }
    }
    return versions;
  }

  async function publishVersion(
    functionName: string,
    description: string | undefined,
  ): Promise<FunctionConfiguration> {
    await waitUntilReady(functionName);
    const published = await getLambdaClient().send(
      new PublishVersionCommand({ FunctionName: functionName, Description: description }),
    );
    return toFunctionConfiguration(published);
  }

  async function listAliases(functionName: string): Promise<FunctionAlias[]> {
    const aliases: FunctionAlias[] = [];
    const paginator = paginateListAliases(
      { client: getLambdaClient() },
      { FunctionName: functionName },
    );
    for await (const page of paginator) {
      aliases.push(...(page.Aliases ?? []).map(toFunctionAlias));
    }
    return aliases;
  }

  async function getAlias(functionName: string, aliasName: string): Promise<FunctionAlias> {
    const alias = await getLambdaClient().send(
      new GetAliasCommand({ FunctionName: functionName, Name: aliasName }),
    );
    return toFunctionAlias(alias);
  }

  async function createAlias(
    functionName: string,
    input: CreateAliasInput,
  ): Promise<FunctionAlias> {
    const alias = await getLambdaClient().send(
      new CreateAliasCommand({
        FunctionName: functionName,
        Name: input.name,
        FunctionVersion: input.functionVersion,
        Description: input.description,
        RoutingConfig: input.additionalVersion ? routingConfig(input.additionalVersion) : undefined,
      }),
    );
    return toFunctionAlias(alias);
  }

  async function updateAlias(
    functionName: string,
    aliasName: string,
    input: AliasInput,
  ): Promise<FunctionAlias> {
    const alias = await getLambdaClient().send(
      new UpdateAliasCommand({
        FunctionName: functionName,
        Name: aliasName,
        FunctionVersion: input.functionVersion,
        Description: input.description ?? '',
        RoutingConfig: routingConfig(input.additionalVersion),
      }),
    );
    return toFunctionAlias(alias);
  }

  async function deleteAlias(functionName: string, aliasName: string): Promise<void> {
    await getLambdaClient().send(
      new DeleteAliasCommand({ FunctionName: functionName, Name: aliasName }),
    );
  }

  async function getFunctionUrlConfig(functionName: string): Promise<FunctionUrlConfig | null> {
    try {
      const config = await getLambdaClient().send(
        new GetFunctionUrlConfigCommand({ FunctionName: functionName }),
      );
      return toFunctionUrlConfig(config);
    } catch (error) {
      if (!isAwsError(error, 'ResourceNotFoundException')) throw error;
      await getConfiguration(functionName);
      return null;
    }
  }

  /**
   * Like the console, a URL without IAM auth also gets the resource-based policy statement
   * that lets anyone call it; the statement is removed again when IAM auth is chosen.
   */
  async function syncPublicUrlPermission(
    functionName: string,
    authType: FunctionUrlAuthType,
  ): Promise<void> {
    const { statements } = await getPolicy(functionName);
    const hasStatement = statements.some((item) => item.sid === FUNCTION_URL_PUBLIC_STATEMENT_ID);
    if (authType === 'NONE' && !hasStatement) {
      await getLambdaClient().send(
        new AddPermissionCommand({
          FunctionName: functionName,
          StatementId: FUNCTION_URL_PUBLIC_STATEMENT_ID,
          Action: 'lambda:InvokeFunctionUrl',
          Principal: '*',
          FunctionUrlAuthType: 'NONE',
        }),
      );
    }
    if (authType === 'AWS_IAM' && hasStatement) {
      await removePermission(functionName, FUNCTION_URL_PUBLIC_STATEMENT_ID);
    }
  }

  async function putFunctionUrlConfig(
    functionName: string,
    input: FunctionUrlInput,
  ): Promise<FunctionUrlConfig> {
    const existing = await getFunctionUrlConfig(functionName);
    const settings = {
      FunctionName: functionName,
      AuthType: input.authType,
      InvokeMode: input.invokeMode,
    };
    if (existing) {
      await getLambdaClient().send(new UpdateFunctionUrlConfigCommand(settings));
    } else {
      await getLambdaClient().send(new CreateFunctionUrlConfigCommand(settings));
    }
    await syncPublicUrlPermission(functionName, input.authType);
    const saved = await getFunctionUrlConfig(functionName);
    if (!saved) throw apiError('ResourceNotFoundException', 404, 'The function URL is missing.');
    return saved;
  }

  async function deleteFunctionUrlConfig(functionName: string): Promise<void> {
    await getLambdaClient().send(
      new DeleteFunctionUrlConfigCommand({ FunctionName: functionName }),
    );
    const { statements } = await getPolicy(functionName);
    if (statements.some((item) => item.sid === FUNCTION_URL_PUBLIC_STATEMENT_ID)) {
      await removePermission(functionName, FUNCTION_URL_PUBLIC_STATEMENT_ID);
    }
  }

  /** Recent invocations, newest first, from the REPORT lines in the function's log group. */
  async function listRecentInvocations(functionName: string): Promise<RecentInvocation[]> {
    const { logGroup } = toFunctionConfiguration(await getConfiguration(functionName));
    const invocations: RecentInvocation[] = [];
    let nextToken: string | undefined;
    try {
      for (let page = 0; page < MAX_REPORT_PAGES; page += 1) {
        const response = await getLogsClient().send(
          new FilterLogEventsCommand({
            logGroupName: logGroup,
            filterPattern: `"${REPORT_FILTER_PATTERN}"`,
            nextToken,
          }),
        );
        for (const event of response.events ?? []) {
          const invocation = toRecentInvocation(event);
          if (invocation) invocations.push(invocation);
        }
        nextToken = response.nextToken;
        if (!nextToken || (response.events ?? []).length === 0) break;
      }
    } catch (error) {
      // No log group yet: the function has not run, or its role cannot write logs
      if (!isAwsError(error, 'ResourceNotFoundException')) throw error;
    }
    return invocations
      .sort((left, right) => (right.timestamp ?? '').localeCompare(left.timestamp ?? ''))
      .slice(0, MAX_RECENT_INVOCATIONS);
  }

  return {
    listFunctions,
    countFunctions,
    getFunction,
    createFunction,
    deleteFunction,
    getFunctionCode,
    deployFunctionCode,
    updateConfiguration,
    invokeFunction,
    getPolicy,
    addPermission,
    replacePermission,
    removePermission,
    listEventSourceMappings,
    listEventSourceMappingsForSource,
    createEventSourceMapping,
    updateEventSourceMapping,
    deleteEventSourceMapping,
    listVersions,
    publishVersion,
    listAliases,
    getAlias,
    createAlias,
    updateAlias,
    deleteAlias,
    getFunctionUrlConfig,
    putFunctionUrlConfig,
    deleteFunctionUrlConfig,
    listRecentInvocations,
    getFunctionMetrics: (functionName: string, window: MetricWindow): Promise<MetricSeries[]> =>
      getFunctionMetrics(getCloudWatchClient(), functionName, window),
  };
}

export type LambdaService = ReturnType<typeof createLambdaService>;
