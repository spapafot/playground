import type {
  ResourceTelemetry,
  TelemetryPipelineDetail,
  TelemetryRuleDetail,
} from './telemetry-types';

const API = '/api/cloudwatch/telemetry';

export const telemetryApiUrls = {
  evaluation: `${API}/evaluation`,
  resources: `${API}/resources`,
  rules: `${API}/rules`,
  rule: (name: string) => `${API}/rules/${encodeURIComponent(name)}`,
  pipelines: `${API}/pipelines`,
  pipeline: (name: string) => `${API}/pipelines/${encodeURIComponent(name)}`,
  pipelineValidations: `${API}/pipeline-validations`,
  enrichment: `${API}/enrichment`,
  otelEnrichment: `${API}/otel-enrichment`,
};

export const DEFAULT_VPC: ResourceTelemetry = {
  resourceType: 'AWS::EC2::VPC',
  resourceIdentifier: 'vpc-00000000000000001',
  sourceType: 'VPC_FLOW_LOGS',
  telemetry: { Logs: 'Disabled', Metrics: 'NotApplicable', Traces: 'NotApplicable' },
  tags: {},
  lastUpdated: null,
};

export function createRule(name: string): TelemetryRuleDetail {
  return {
    name,
    arn: `arn:aws:observabilityadmin:us-east-1:000000000000:telemetry-rule/${name}`,
    resourceType: 'AWS::EC2::VPC',
    telemetryType: 'Logs',
    sourceTypes: ['VPC_FLOW_LOGS'],
    created: '2026-12-20T08:00:00.000Z',
    lastUpdated: '2026-12-20T08:00:00.000Z',
    settings: {
      resourceType: 'AWS::EC2::VPC',
      telemetryType: 'Logs',
      sourceTypes: ['VPC_FLOW_LOGS'],
      destination: {
        logGroupPattern: '/aws/vpc/<resourceId>',
        retentionInDays: 7,
        vpcFlowLogs: { trafficType: 'ALL', maxAggregationInterval: 600 },
      },
      selectionCriteria: '',
    },
  };
}

export function createPipeline(name: string): TelemetryPipelineDetail {
  return {
    name,
    arn: `arn:aws:observabilityadmin:us-east-1:000000000000:telemetry-pipeline/${name}`,
    status: 'ACTIVE',
    statusReason: 'Pipeline is active and processing data',
    sources: ['http'],
    processorCount: 0,
    processors: [],
    sinks: ['cloudwatch_logs'],
    configuration: 'pipeline:\n  source:\n    http: {}\n  sink:\n    - cloudwatch_logs: {}\n',
    created: '2026-12-20T08:00:00.000Z',
    lastUpdated: '2026-12-20T08:00:00.000Z',
  };
}
