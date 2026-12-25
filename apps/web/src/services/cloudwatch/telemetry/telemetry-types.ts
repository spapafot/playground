/** NOT_STARTED, STARTING, RUNNING, STOPPING, STOPPED, FAILED_START or FAILED_STOP. */
export interface TelemetryEvaluation {
  status: string;
  failureReason: string | null;
}

export interface ResourceTelemetry {
  resourceType: string;
  resourceIdentifier: string;
  sourceType: string | null;
  /** Enabled, Disabled or NotApplicable for each of Logs, Metrics, Traces and Insights. */
  telemetry: Record<string, string>;
  tags: Record<string, string>;
  lastUpdated: string | null;
}

export interface VpcTagField {
  /** network-interface, instance or auto-scaling-group. */
  resourceType: string;
  tagKeys: string[];
}

export interface VpcFlowLogSettings {
  trafficType: string;
  maxAggregationInterval: number;
  /** The record fields, such as "${version} ${srcaddr}"; empty for the default format. */
  logFormat: string;
  tagFields: VpcTagField[];
}

export interface WafFilter {
  behavior: string;
  requirement: string;
  actions: string[];
  labels: string[];
}

export interface WafLoggingSettings {
  redactedFields: { uriPath: boolean; queryString: boolean; method: boolean; headers: string[] };
  loggingFilter: { defaultBehavior: string; filters: WafFilter[] } | null;
}

/** A CloudTrail advanced event selector, in the API's own shape. */
export interface AdvancedEventSelector {
  Name?: string;
  FieldSelectors: ({ Field: string } & Partial<Record<string, string[] | string>>)[];
}

export interface TelemetryRuleSettings {
  resourceType: string;
  telemetryType: string;
  sourceTypes: string[];
  destination: {
    logGroupPattern: string;
    retentionInDays: number | null;
    /** Empty when the log groups use the CloudWatch Logs encryption. */
    kmsKeyArn: string;
    vpcFlowLogs: VpcFlowLogSettings | null;
  } | null;
  selectionCriteria: string;
  allowFieldUpdates: boolean;
  logTypes: string[];
  loadBalancerLogging: { outputFormat: string | null; fieldDelimiter: string } | null;
  wafLogging: WafLoggingSettings | null;
  cloudTrailEventSelectors: AdvancedEventSelector[] | null;
  mskEnhancedMonitoring: string | null;
}

export interface TelemetryRuleSummary {
  name: string;
  arn: string;
  resourceType: string | null;
  telemetryType: string | null;
  sourceTypes: string[];
  created: string | null;
  lastUpdated: string | null;
}

export interface TelemetryRuleDetail extends TelemetryRuleSummary {
  settings: TelemetryRuleSettings;
}

/** Only what differs between the two is saved. */
export interface TelemetryRuleEdit {
  settings: TelemetryRuleSettings;
  /** The settings that the form was opened with. */
  loaded: TelemetryRuleSettings;
}

export interface CreateTelemetryRuleInput extends TelemetryRuleSettings {
  name: string;
}

export interface TelemetryPipelineSummary {
  name: string;
  arn: string;
  status: string;
  sources: string[];
  processorCount: number;
  sinks: string[];
  created: string | null;
  lastUpdated: string | null;
}

export interface TelemetryPipelineDetail extends TelemetryPipelineSummary {
  statusReason: string | null;
  configuration: string;
  processors: string[];
  lastRefreshed: string | null;
  sourceProgress: { active: number; total: number } | null;
}

export interface PipelineTestInput {
  configuration: string;
  /** STRING or JSON. */
  recordFormat: string;
  /** LOG or METRIC. */
  signalType: string;
  records: string[];
}

export interface PipelineTestResult {
  record: { data: string; format: string | null } | null;
  error: string | null;
}

export interface PipelineConfigurationError {
  message: string;
  field: string | null;
}

export interface TelemetryEnrichment {
  status: string;
  resourceExplorerViewArn: string | null;
}

export interface MetricSelector {
  namespace: string;
  metricNames: string[];
}

export interface OTelEnrichment {
  status: string;
  enableTagEnrichment: boolean;
  includeFilters: MetricSelector[];
  excludeFilters: MetricSelector[];
  created: string | null;
  lastUpdated: string | null;
}

export type LoadedOTelEnrichment = Pick<
  OTelEnrichment,
  'status' | 'enableTagEnrichment' | 'includeFilters' | 'excludeFilters'
>;

export interface OTelEnrichmentInput {
  running: boolean;
  enableTagEnrichment?: boolean;
  includeFilters?: MetricSelector[];
  excludeFilters?: MetricSelector[];
  /** What the dialog was opened with: the API refuses a save that was built from an old state. */
  loaded?: LoadedOTelEnrichment;
}

/** AES256 (Amazon S3 managed keys) or aws:kms (an AWS KMS key). */
export type S3TableEncryptionAlgorithm = 'AES256' | 'aws:kms';

export interface S3TableIntegrationEncryption {
  algorithm: S3TableEncryptionAlgorithm;
  /** The KMS key of aws:kms encryption; null for Amazon S3 managed keys. */
  kmsKeyArn: string | null;
}

export interface S3TableIntegration {
  arn: string;
  /** ACTIVE or DELETING. */
  status: string;
  roleArn: string;
  encryption: S3TableIntegrationEncryption;
  destinationTableBucketArn: string | null;
  created: string | null;
}

export interface CreateS3TableIntegrationInput {
  /** An existing role, or the name of a new role the API creates for CloudWatch Logs. */
  role: { roleArn: string } | { newRoleName: string };
  encryption: S3TableIntegrationEncryption;
}

/** A data source whose log events CloudWatch Logs delivers to the integration's tables. */
export interface S3TableIntegrationDataSource {
  /** The association's identifier, which removing it takes. */
  identifier: string;
  name: string;
  type: string;
  /** ACTIVE, UNHEALTHY, FAILED or DATA_SOURCE_DELETE_IN_PROGRESS. */
  status: string;
  statusReason: string | null;
  created: string | null;
}

export interface AssociateDataSourceInput {
  name: string;
  type: string;
}
