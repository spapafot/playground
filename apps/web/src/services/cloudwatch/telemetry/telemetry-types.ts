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

export interface VpcFlowLogSettings {
  trafficType: string;
  maxAggregationInterval: number;
}

export interface TelemetryRuleSettings {
  resourceType: string;
  telemetryType: string;
  sourceTypes: string[];
  destination: {
    logGroupPattern: string;
    retentionInDays: number | null;
    vpcFlowLogs: VpcFlowLogSettings | null;
  } | null;
  selectionCriteria: string;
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

export interface OTelEnrichmentInput {
  running: boolean;
  enableTagEnrichment?: boolean;
  includeFilters?: MetricSelector[];
  excludeFilters?: MetricSelector[];
}
