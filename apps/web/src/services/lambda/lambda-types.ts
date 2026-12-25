import type { MetricSeries } from '../../components/MetricChart';
import type { MetricTimeWindow } from '../../components/metric-time-range';

/** Mirrors the DTOs of the areas in apps/api/src/services/lambda. */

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
  /** Execution role ARN. */
  role: string;
}

export interface FunctionLayer {
  /** The ARN of one layer version. */
  arn: string;
  codeSize: number;
}

export interface FunctionVpc {
  vpcId: string;
  subnetIds: string[];
  securityGroupIds: string[];
}

export interface FunctionFileSystem {
  /** An access point of EFS or S3 Files. */
  arn: string;
  localMountPath: string;
}

export interface DurableSettings {
  executionTimeout: number;
  retentionPeriodInDays: number;
}

export interface LoggingSettings {
  logFormat: 'Text' | 'JSON';
  /** Levels only exist for JSON logs. */
  applicationLogLevel?: string;
  systemLogLevel?: string;
  logGroup: string;
}

export interface FunctionConfiguration extends FunctionSummary {
  /** "$LATEST" or a published version number. */
  version: string;
  codeSha256: string;
  ephemeralStorageSize: number;
  environment: Record<string, string>;
  /** The customer managed key for the environment variables; null for the AWS managed key. */
  kmsKeyArn: string | null;
  state: string | null;
  stateReason: string | null;
  lastUpdateStatus: string | null;
  lastUpdateStatusReason: string | null;
  revisionId: string | null;
  logGroup: string;
  logFormat: string | null;
  /** Null while the log format is text, which has no levels. */
  applicationLogLevel: string | null;
  systemLogLevel: string | null;
  snapStart: string | null;
  /** "Active" sends traces to X-Ray. */
  tracingMode: string | null;
  layers: FunctionLayer[];
  /** Null when the function is not connected to a VPC. */
  vpc: FunctionVpc | null;
  fileSystems: FunctionFileSystem[];
  /** Null when the function is not durable. */
  durable: DurableSettings | null;
  tenantIsolationMode: string | null;
  /** Set when the function runs on an EC2 capacity provider. */
  capacityProviderArn: string | null;
  runtimeVersionArn: string | null;
}

export interface FunctionDetail extends FunctionConfiguration {
  /** Null when the function has no URL, and for published versions. */
  functionUrl: string | null;
}

export interface CodeFile {
  path: string;
  content: string;
  size: number;
}

export interface OmittedFile {
  path: string;
  size: number;
  reason: 'binary' | 'too-large';
}

export interface FunctionCode {
  files: CodeFile[];
  omittedFiles: OmittedFile[];
  editable: boolean;
  unavailableReason: string | null;
  /** The customer managed key that encrypts the package; null for the AWS managed key. */
  sourceKmsKeyArn: string | null;
  /** Changes with every deployment of other code. */
  codeSha256: string;
}

export interface InvocationReport {
  requestId: string;
  durationMs: number | null;
  billedDurationMs: number | null;
  memorySizeMb: number | null;
  maxMemoryUsedMb: number | null;
  initDurationMs: number | null;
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

/** The fields of one statement; the statement ID is in the path when a statement is edited. */
export interface PermissionFields {
  principal: string;
  action: string;
  sourceArn?: string;
  sourceAccount?: string;
  /** For an edit: the statement as the form opened with it. */
  loaded?: EditablePermission;
}

export interface AddPermissionInput extends PermissionFields {
  statementId: string;
}

export interface FunctionPolicy {
  /** Null when the resource-based policy is empty. */
  document: string | null;
  statements: PolicyStatement[];
  revisionId: string | null;
}

/** The number of event pollers of provisioned mode. */
export interface PollerCapacity {
  minimum: number;
  maximum: number;
}

export interface EventSourceMapping {
  uuid: string;
  eventSourceMappingArn: string | null;
  eventSourceArn: string | null;
  functionArn: string | null;
  /** "Creating", "Enabled", "Disabled", "Updating", "Deleting", ... */
  state: string | null;
  stateTransitionReason: string | null;
  batchSize: number | null;
  maximumBatchingWindowInSeconds: number | null;
  maximumConcurrency: number | null;
  reportBatchItemFailures: boolean;
  filterPatterns: string[];
  lastModified: string | null;
  lastProcessingResult: string | null;
  /** Encrypts the filter criteria. */
  kmsKeyArn: string | null;
  metricsEnabled: boolean;
  /** Provisioned mode. */
  provisionedPollers: PollerCapacity | null;
  startingPosition: string | null;
  /** The settings below are null for a source that does not have them; -1 is "no limit". */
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

export interface FunctionAlias {
  name: string;
  aliasArn: string;
  functionVersion: string;
  description: string;
  /** Extra version and its share of the traffic in percent. */
  additionalVersionWeights: Record<string, number>;
  revisionId: string | null;
}

export interface FunctionUrlCors {
  allowOrigins: string[];
  allowMethods: string[];
  allowHeaders: string[];
  exposeHeaders: string[];
  allowCredentials: boolean;
  maxAge: number | null;
}

export interface FunctionUrlConfig {
  functionUrl: string;
  authType: string;
  invokeMode: string | null;
  creationTime: string | null;
  lastModifiedTime: string | null;
  cors: FunctionUrlCors | null;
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

/** A row of the Monitor tab's "Most expensive invocations in GB-seconds" table. */
export interface ExpensiveInvocation {
  timestamp: string | null;
  requestId: string;
  logStreamName: string | null;
  billedDurationMs: number;
  memorySizeMb: number;
  billedGbSeconds: number;
}

/** A row of the Monitor tab's "Failed invocations" table: the log line of the failure. */
export interface FailedInvocation {
  timestamp: string | null;
  requestId: string | null;
  logStreamName: string | null;
  message: string;
}

/** The Monitor graphs' data with the window it was read for, so the x axis matches it. */
export interface FunctionMetrics {
  window: MetricTimeWindow;
  metrics: MetricSeries[];
}

export type ExecutionRoleInput = { type: 'create' } | { type: 'existing'; roleArn: string };

export interface CreateFunctionInput {
  functionName: string;
  runtime: string;
  architecture: Architecture;
  executionRole: ExecutionRoleInput;
  blueprintId?: string;
  tags?: Record<string, string>;
  vpc?: Omit<FunctionVpc, 'vpcId'>;
  functionUrl?: FunctionUrlInput;
  codeSigningConfigArn?: string;
  /** Encrypts the deployment package. */
  sourceKmsKeyArn?: string;
  durable?: DurableSettings;
  isTenantIsolated?: boolean;
  capacityProviderArn?: string;
}

/** The settings to change; null removes one, undefined leaves it as it is. */
export interface UpdateConfigurationInput {
  description?: string;
  memorySize?: number;
  timeout?: number;
  ephemeralStorageSize?: number;
  role?: string;
  /** Only the variables that were edited; the others stay as they are now. */
  environmentChanges?: { changed: Record<string, string>; removedKeys: string[] };
  kmsKeyArn?: string | null;
  runtime?: string;
  handler?: string;
  snapStart?: 'PublishedVersions' | 'None';
  tracingMode?: 'Active' | 'PassThrough';
  /** Only the fields that were edited. */
  logging?: Partial<LoggingSettings>;
  /** Layer version ARNs in the order they are applied. */
  layers?: string[];
  /** Goes behind the layers that the function has now. */
  addedLayer?: string;
  vpc?: Omit<FunctionVpc, 'vpcId'> | null;
  fileSystem?: FunctionFileSystem | null;
  durable?: DurableSettings;
  /**
   * What the page was opened with, for the settings that a save replaces as a whole, and the log
   * format for new log levels. The API refuses the save when they changed since.
   */
  loaded?: Partial<Pick<FunctionDetail, 'layers' | 'vpc' | 'fileSystems' | 'logFormat'>>;
}

export interface FileRename {
  from: string;
  to: string;
}

/** What to change in the deployed package; parts without changes are left out. */
export interface CodeChanges {
  files?: FileChange[];
  renamedPaths?: FileRename[];
  deletedPaths?: string[];
}

export interface DeployCodeInput extends CodeChanges {
  /** The package that the editor was opened with; the API refuses to deploy over another one. */
  loaded: Pick<FunctionCode, 'codeSha256'>;
}

export interface FileChange {
  path: string;
  content: string;
}

export interface InvokeInput {
  /** JSON text. */
  payload: string;
  invocationType: InvocationType;
  qualifier?: string;
  /** For a function with tenant isolation. */
  tenantId?: string;
}

/** Null turns a setting off. */
export interface UpdateEventSourceMappingInput {
  enabled?: boolean;
  batchSize?: number;
  maximumBatchingWindowInSeconds?: number;
  maximumConcurrency?: number | null;
  reportBatchItemFailures?: boolean;
  filterPatterns?: string[];
  kmsKeyArn?: string | null;
  metricsEnabled?: boolean;
  provisionedPollers?: PollerCapacity | null;
  maximumRetryAttempts?: number;
  maximumRecordAgeInSeconds?: number;
  bisectBatchOnFunctionError?: boolean;
  parallelizationFactor?: number;
  tumblingWindowInSeconds?: number;
  onFailureDestinationArn?: string | null;
  /**
   * With new filters: the ones that the form opened with, which the API merges. With new limits of
   * the provisioned mode: the stored ones, which the API refuses to replace by others.
   */
  loaded?: Partial<Pick<EventSourceMapping, 'filterPatterns' | 'provisionedPollers'>>;
}

export type StartingPosition = 'LATEST' | 'TRIM_HORIZON' | 'AT_TIMESTAMP';

export interface CreateEventSourceMappingInput extends Omit<
  UpdateEventSourceMappingInput,
  'loaded'
> {
  eventSourceArn: string;
  enabled: boolean;
  startingPosition?: StartingPosition;
  startingPositionTimestamp?: string;
  topic?: string;
  consumerGroupId?: string;
  queue?: string;
  virtualHost?: string;
  credentialsSecretArn?: string;
  tags?: Record<string, string>;
}

export interface AliasInput {
  functionVersion: string;
  description?: string;
  /** A second version and the percentage (0-100) of invocations it receives. */
  additionalVersion?: { version: string; weight: number };
}

export interface CreateAliasInput extends AliasInput {
  name: string;
}

/** Only what changed. */
export interface UpdateAliasInput {
  functionVersion?: string;
  description?: string;
  /** Null for an alias that points to one version only. */
  additionalVersion?: AliasInput['additionalVersion'] | null;
  /** With an additional version: the stored one, which the API refuses to replace by another. */
  loaded?: Pick<FunctionAlias, 'additionalVersionWeights'>;
}

export interface FunctionUrlInput {
  authType: FunctionUrlAuthType;
  invokeMode?: FunctionUrlInvokeMode;
  /** Null turns CORS off. */
  cors?: FunctionUrlCors | null;
}

/** Only what changed. The API keeps everything that is left out, also inside CORS. */
export interface FunctionUrlUpdate {
  authType?: FunctionUrlAuthType;
  invokeMode?: FunctionUrlInvokeMode;
  /** Null turns CORS off. */
  cors?: Partial<FunctionUrlCors> | null;
  /**
   * With CORS settings: what they were edited from. The API merges the lists, and refuses the save
   * when CORS was turned on or off since.
   */
  loaded?: Pick<FunctionUrlConfig, 'cors'>;
}

/** A role from the IAM module, used by the execution role pickers. */
export interface RoleOption {
  roleName: string;
  arn: string;
}
