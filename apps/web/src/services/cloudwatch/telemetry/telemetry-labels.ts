import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';

/** Every resource type a telemetry rule can cover, in the order the form lists them. */
export const RESOURCE_TYPE_LABELS: Readonly<Record<string, string>> = {
  'AWS::EC2::Instance': 'EC2 instance',
  'AWS::EC2::VPC': 'VPC',
  'AWS::Lambda::Function': 'Lambda function',
  'AWS::CloudTrail': 'CloudTrail',
  'AWS::EKS::Cluster': 'EKS cluster',
  'AWS::WAFv2::WebACL': 'WAF web ACL',
  'AWS::ElasticLoadBalancingV2::LoadBalancer': 'Elastic Load Balancing load balancer',
  'AWS::Route53Resolver::ResolverEndpoint': 'Route 53 Resolver endpoint',
  'AWS::CloudFront::Distribution': 'CloudFront distribution',
  'AWS::S3::Bucket': 'S3 bucket',
  'AWS::MSK::Cluster': 'MSK cluster',
  'AWS::NetworkFirewall::Firewall': 'Network Firewall firewall',
  'AWS::Config::ConfigurationRecorder': 'Config configuration recorder',
  'AWS::SecurityHub::Hub': 'Security Hub CSPM',
  'AWS::SecurityHub::HubV2': 'Security Hub',
  'AWS::Bedrock::KnowledgeBase': 'Bedrock knowledge base',
  'AWS::BedrockAgentCore::Runtime': 'AgentCore runtime',
  'AWS::BedrockAgentCore::Browser': 'AgentCore browser',
  'AWS::BedrockAgentCore::CodeInterpreter': 'AgentCore code interpreter',
  'AWS::BedrockAgentCore::Gateway': 'AgentCore gateway',
  'AWS::BedrockAgentCore::Memory': 'AgentCore memory',
  'AWS::BedrockAgentCore::WorkloadIdentity': 'AgentCore workload identity',
  'AWS::BedrockAgentCore::PaymentManager': 'AgentCore payment manager',
  'AWS::XRay::TransactionSearchConfig': 'X-Ray Transaction Search',
  'AWS::CloudWatch::OTelEnrichment': 'CloudWatch OTel enrichment',
  'AWS::CloudWatchOmni': 'CloudWatch Omni',
};

export function resourceTypeLabel(resourceType: string | null): string {
  if (!resourceType) return EMPTY_VALUE;
  return RESOURCE_TYPE_LABELS[resourceType] ?? resourceType;
}

export const TELEMETRY_TYPES = ['Logs', 'Metrics', 'Traces', 'Insights'] as const;
export const LOGS_TELEMETRY_TYPE = 'Logs';
export const METRICS_TELEMETRY_TYPE = 'Metrics';
export const VPC_RESOURCE_TYPE = 'AWS::EC2::VPC';
export const CLOUDTRAIL_RESOURCE_TYPE = 'AWS::CloudTrail';
export const LOAD_BALANCER_RESOURCE_TYPE = 'AWS::ElasticLoadBalancingV2::LoadBalancer';
export const WAF_RESOURCE_TYPE = 'AWS::WAFv2::WebACL';
export const MSK_RESOURCE_TYPE = 'AWS::MSK::Cluster';
/** CloudWatch Omni sends its events to a log group CloudWatch manages: no destination to set. */
export const NO_DESTINATION_RESOURCE_TYPES: readonly string[] = ['AWS::CloudWatchOmni'];

export const LOG_TYPE_LABELS: Readonly<Record<string, string>> = {
  APPLICATION_LOGS: 'Application logs',
  USAGE_LOGS: 'Usage logs',
  SECURITY_FINDING_LOGS: 'Security finding logs',
  ACCESS_LOGS: 'Access logs',
  CONNECTION_LOGS: 'Connection logs',
  S3_SERVER_ACCESS_LOGS: 'Server access logs',
  ALB_ACCESS_LOGS: 'Access logs',
  ALB_CONNECTION_LOGS: 'Connection logs',
  ALB_HEALTH_CHECK_LOGS: 'Health check logs',
  FLOW_LOGS: 'Flow logs',
  ALERT_LOGS: 'Alert logs',
  TLS_LOGS: 'TLS logs',
  AWS_CONFIG_CONFIGURATION_ITEM_LOGS: 'Configuration item logs',
};

const AGENTCORE_LOG_TYPES = ['APPLICATION_LOGS', 'USAGE_LOGS'];

/** The log types a resource type delivers, for the rule's "Log types" choice. */
export const LOG_TYPES_BY_RESOURCE_TYPE: Readonly<Record<string, readonly string[]>> = {
  'AWS::ElasticLoadBalancingV2::LoadBalancer': [
    'ALB_ACCESS_LOGS',
    'ALB_CONNECTION_LOGS',
    'ALB_HEALTH_CHECK_LOGS',
  ],
  'AWS::CloudFront::Distribution': ['ACCESS_LOGS', 'CONNECTION_LOGS'],
  'AWS::S3::Bucket': ['S3_SERVER_ACCESS_LOGS'],
  'AWS::NetworkFirewall::Firewall': ['FLOW_LOGS', 'ALERT_LOGS', 'TLS_LOGS'],
  'AWS::Config::ConfigurationRecorder': ['AWS_CONFIG_CONFIGURATION_ITEM_LOGS'],
  'AWS::SecurityHub::Hub': ['SECURITY_FINDING_LOGS'],
  'AWS::SecurityHub::HubV2': ['SECURITY_FINDING_LOGS'],
  'AWS::Bedrock::KnowledgeBase': ['APPLICATION_LOGS'],
  'AWS::BedrockAgentCore::PaymentManager': ['APPLICATION_LOGS'],
  'AWS::BedrockAgentCore::Runtime': AGENTCORE_LOG_TYPES,
  'AWS::BedrockAgentCore::Browser': AGENTCORE_LOG_TYPES,
  'AWS::BedrockAgentCore::CodeInterpreter': AGENTCORE_LOG_TYPES,
  'AWS::BedrockAgentCore::Gateway': AGENTCORE_LOG_TYPES,
  'AWS::BedrockAgentCore::Memory': AGENTCORE_LOG_TYPES,
  'AWS::BedrockAgentCore::WorkloadIdentity': AGENTCORE_LOG_TYPES,
};

export const OUTPUT_FORMAT_OPTIONS = [
  { value: '', label: 'Default' },
  { value: 'plain', label: 'Plain text' },
  { value: 'json', label: 'JSON' },
];

export const MSK_MONITORING_OPTIONS = [
  { value: 'DEFAULT', label: 'Default' },
  { value: 'PER_BROKER', label: 'Per broker' },
  { value: 'PER_TOPIC_PER_BROKER', label: 'Per topic per broker' },
  { value: 'PER_TOPIC_PER_PARTITION', label: 'Per topic per partition' },
];

export const WAF_ACTION_OPTIONS = [
  { value: 'ALLOW', label: 'Allow' },
  { value: 'BLOCK', label: 'Block' },
  { value: 'COUNT', label: 'Count' },
  { value: 'CAPTCHA', label: 'CAPTCHA' },
  { value: 'CHALLENGE', label: 'Challenge' },
  { value: 'EXCLUDED_AS_COUNT', label: 'Excluded as count' },
];

export const FILTER_BEHAVIOR_OPTIONS = [
  { value: 'KEEP', label: 'Keep logs' },
  { value: 'DROP', label: 'Drop logs' },
];

export const FILTER_REQUIREMENT_OPTIONS = [
  { value: 'MEETS_ALL', label: 'Meets all conditions' },
  { value: 'MEETS_ANY', label: 'Meets any condition' },
];

export interface VpcTagFieldDefinition {
  /** The field's name in the log format, without ${}. */
  field: string;
  /** The resource type whose tag the field shows. */
  resourceType: string;
  /** 0 for the first tag field of the resource type, 1 for the second. */
  position: number;
  label: string;
}

/** The EC2 tag fields a flow log format can use; each needs the tag key it shows. */
export const VPC_TAG_FIELDS: readonly VpcTagFieldDefinition[] = [
  {
    field: 'interface-tag',
    resourceType: 'network-interface',
    position: 0,
    label: 'Network interface tag',
  },
  {
    field: 'interface-tag-2',
    resourceType: 'network-interface',
    position: 1,
    label: 'Second network interface tag',
  },
  { field: 'instance-tag', resourceType: 'instance', position: 0, label: 'Instance tag' },
  { field: 'instance-tag-2', resourceType: 'instance', position: 1, label: 'Second instance tag' },
  {
    field: 'asg-tag',
    resourceType: 'auto-scaling-group',
    position: 0,
    label: 'Auto Scaling group tag',
  },
  {
    field: 'asg-tag-2',
    resourceType: 'auto-scaling-group',
    position: 1,
    label: 'Second Auto Scaling group tag',
  },
];

export const SOURCE_TYPE_LABELS: Readonly<Record<string, string>> = {
  VPC_FLOW_LOGS: 'VPC flow logs',
  EKS_API_LOGS: 'API server logs',
  EKS_AUDIT_LOGS: 'Audit logs',
  EKS_AUTHENTICATOR_LOGS: 'Authenticator logs',
  EKS_CONTROLLER_MANAGER_LOGS: 'Controller manager logs',
  EKS_SCHEDULER_LOGS: 'Scheduler logs',
  ROUTE53_RESOLVER_QUERY_LOGS: 'Resolver query logs',
};

/** The log sources a resource type has; types with one kind of logs have none to choose. */
export const SOURCE_TYPES_BY_RESOURCE_TYPE: Readonly<Record<string, readonly string[]>> = {
  'AWS::EC2::VPC': ['VPC_FLOW_LOGS'],
  'AWS::EKS::Cluster': [
    'EKS_API_LOGS',
    'EKS_AUDIT_LOGS',
    'EKS_AUTHENTICATOR_LOGS',
    'EKS_CONTROLLER_MANAGER_LOGS',
    'EKS_SCHEDULER_LOGS',
  ],
  'AWS::Route53Resolver::ResolverEndpoint': ['ROUTE53_RESOLVER_QUERY_LOGS'],
};

export function sourceTypesLabel(sourceTypes: readonly string[]): string {
  if (sourceTypes.length === 0) return EMPTY_VALUE;
  return sourceTypes.map((type) => SOURCE_TYPE_LABELS[type] ?? type).join(', ');
}

export const VPC_TRAFFIC_TYPE_OPTIONS = [
  { value: 'ALL', label: 'All' },
  { value: 'ACCEPT', label: 'Accept' },
  { value: 'REJECT', label: 'Reject' },
];

export const VPC_AGGREGATION_OPTIONS = [
  { value: '60', label: '1 minute' },
  { value: '600', label: '10 minutes' },
];

interface StatusDisplay {
  type: StatusIndicatorProps.Type;
  label: string;
}

const EVALUATION_STATUS: Readonly<Record<string, StatusDisplay>> = {
  NOT_STARTED: { type: 'stopped', label: 'Off' },
  STOPPED: { type: 'stopped', label: 'Off' },
  STARTING: { type: 'in-progress', label: 'Turning on' },
  RUNNING: { type: 'success', label: 'On' },
  STOPPING: { type: 'in-progress', label: 'Turning off' },
  FAILED_START: { type: 'error', label: 'Failed to turn on' },
  FAILED_STOP: { type: 'error', label: 'Failed to turn off' },
};

export function evaluationStatus(status: string): StatusDisplay {
  return EVALUATION_STATUS[status] ?? { type: 'info', label: status };
}

const PIPELINE_STATUS: Readonly<Record<string, StatusDisplay>> = {
  ACTIVE: { type: 'success', label: 'Active' },
  CREATING: { type: 'in-progress', label: 'Creating' },
  UPDATING: { type: 'in-progress', label: 'Updating' },
  DELETING: { type: 'in-progress', label: 'Deleting' },
  CREATE_FAILED: { type: 'error', label: 'Create failed' },
  UPDATE_FAILED: { type: 'error', label: 'Update failed' },
};

export function pipelineStatus(status: string): StatusDisplay {
  return PIPELINE_STATUS[status] ?? { type: 'info', label: status || EMPTY_VALUE };
}

/** Running, Stopped or Impaired, for resource tags on telemetry and OTel enrichment. */
export function enrichmentStatus(status: string): StatusDisplay {
  if (status === 'Running') return { type: 'success', label: 'On' };
  if (status === 'Impaired') return { type: 'warning', label: 'Impaired' };
  return { type: 'stopped', label: 'Off' };
}

const TELEMETRY_STATE: Readonly<Record<string, StatusDisplay>> = {
  Enabled: { type: 'success', label: 'Enabled' },
  Disabled: { type: 'stopped', label: 'Disabled' },
};

/** Null for NotApplicable, which the table shows as "-". */
export function telemetryState(state: string | undefined): StatusDisplay | null {
  return state ? (TELEMETRY_STATE[state] ?? null) : null;
}

const S3_TABLE_INTEGRATION_STATUS: Readonly<Record<string, StatusDisplay>> = {
  ACTIVE: { type: 'success', label: 'Active' },
  DELETING: { type: 'in-progress', label: 'Deleting' },
};

/** ACTIVE or DELETING, for S3 table integrations. */
export function s3TableIntegrationStatus(status: string): StatusDisplay {
  return S3_TABLE_INTEGRATION_STATUS[status] ?? { type: 'info', label: status || EMPTY_VALUE };
}

const S3_TABLE_DATA_SOURCE_STATUS: Readonly<Record<string, StatusDisplay>> = {
  ACTIVE: { type: 'success', label: 'Active' },
  UNHEALTHY: { type: 'warning', label: 'Unhealthy' },
  FAILED: { type: 'error', label: 'Failed' },
  DATA_SOURCE_DELETE_IN_PROGRESS: { type: 'in-progress', label: 'Removing' },
};

/** The status of a data source associated with an S3 table integration. */
export function s3TableDataSourceStatus(status: string): StatusDisplay {
  return S3_TABLE_DATA_SOURCE_STATUS[status] ?? { type: 'info', label: status || EMPTY_VALUE };
}

/** The S3 table integration's server-side encryption: AES256 or aws:kms. */
export function s3TableEncryptionLabel(algorithm: string): string {
  if (algorithm === 'AES256') return 'SSE-S3';
  if (algorithm === 'aws:kms') return 'SSE-KMS';
  return algorithm || EMPTY_VALUE;
}
