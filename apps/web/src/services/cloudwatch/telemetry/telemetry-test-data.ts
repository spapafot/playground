import type {
  ResourceTelemetry,
  S3TableIntegration,
  S3TableIntegrationDataSource,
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
  pipelineTests: `${API}/pipeline-tests`,
  pipelineRefresh: (name: string) => `${API}/pipelines/${encodeURIComponent(name)}/refresh`,
  enrichment: `${API}/enrichment`,
  otelEnrichment: `${API}/otel-enrichment`,
  s3TableIntegrations: `${API}/s3-table-integrations`,
  s3TableIntegration: (arn: string) => `${API}/s3-table-integrations/${encodeURIComponent(arn)}`,
  s3TableIntegrationSources: (arn: string) =>
    `${API}/s3-table-integrations/${encodeURIComponent(arn)}/sources`,
  s3TableIntegrationSource: (arn: string, identifier: string) =>
    `${API}/s3-table-integrations/${encodeURIComponent(arn)}/sources/${encodeURIComponent(identifier)}`,
};

export const NO_DELIVERY_SETTINGS = {
  allowFieldUpdates: false,
  logTypes: [],
  loadBalancerLogging: null,
  wafLogging: null,
  cloudTrailEventSelectors: null,
  mskEnhancedMonitoring: null,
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
        kmsKeyArn: '',
        vpcFlowLogs: {
          trafficType: 'ALL',
          maxAggregationInterval: 600,
          logFormat: '',
          tagFields: [],
        },
      },
      selectionCriteria: '',
      ...NO_DELIVERY_SETTINGS,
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
    lastRefreshed: null,
    sourceProgress: null,
    created: '2026-12-20T08:00:00.000Z',
    lastUpdated: '2026-12-20T08:00:00.000Z',
  };
}

export const S3_TABLE_INTEGRATION_ARN =
  'arn:aws:observabilityadmin:us-east-1:000000000000:s3tableintegration/0123456789abcdef';

export function createS3TableIntegration(
  overrides: Partial<S3TableIntegration> = {},
): S3TableIntegration {
  return {
    arn: S3_TABLE_INTEGRATION_ARN,
    status: 'ACTIVE',
    roleArn: 'arn:aws:iam::000000000000:role/logs-to-tables',
    encryption: { algorithm: 'AES256', kmsKeyArn: null },
    destinationTableBucketArn:
      'arn:aws:s3tables:us-east-1:000000000000:bucket/aws-cloudwatch-telemetry-0123456789abcdef',
    created: '2026-01-02T03:04:05.000Z',
    ...overrides,
  };
}

export function createS3TableDataSource(
  overrides: Partial<S3TableIntegrationDataSource> = {},
): S3TableIntegrationDataSource {
  return {
    identifier: '00000000-0000-4000-8000-000000000001',
    name: 'amazon_vpc',
    type: 'flow',
    status: 'ACTIVE',
    statusReason: null,
    created: '2026-01-02T03:04:05.000Z',
    ...overrides,
  };
}
